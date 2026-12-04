// Direct WebHID driver for Sony DualSense (0x054c:0x0ce6) & DualSense Edge (0x054c:0x0df2)
// Supports both USB (Report 0x02, 48 bytes) and Bluetooth (Report 0x31, 78 bytes with CRC32)

export type TriggerEffectKind =
  | 'off'
  | 'continuous'
  | 'weapon'
  | 'feedback'
  | 'vibration';

export interface TriggerEffectConfig {
  kind: TriggerEffectKind;
  param1?: number; // start pos / force / freq (0..255)
  param2?: number; // end pos / strength / amp (0..255)
  param3?: number; // strength / freq (0..255)
}

export interface DualSenseHidState {
  connected: boolean;
  transport: 'usb' | 'bluetooth' | 'none';
  productName: string;
  error?: 'iframe_policy' | 'cancelled' | 'busy' | 'unsupported' | null;
}

const SONY_VENDOR_ID = 0x054c;
const DUALSENSE_PIDS = [0x0ce6, 0x0df2];

// Precomputed IEEE 802.3 CRC-32 table (zero allocations per packet)
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function computeBtCrc32(reportWithId: Uint8Array, lengthWithoutCrc: number): number {
  // DualSense Bluetooth output report CRC32 is seeded with 0xA2 prefix byte
  let crc = 0xffffffff;
  crc = CRC_TABLE[(crc ^ 0xa2) & 0xff] ^ (crc >>> 8);
  for (let i = 0; i < lengthWithoutCrc; i++) {
    crc = CRC_TABLE[(crc ^ reportWithId[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodeTriggerEffect(out: Uint8Array, offset: number, cfg: TriggerEffectConfig): void {
  // Clear 11-byte trigger block
  for (let i = 0; i < 11; i++) out[offset + i] = 0;

  const p1 = Math.max(0, Math.min(255, Math.round(cfg.param1 ?? 0)));
  const p2 = Math.max(0, Math.min(255, Math.round(cfg.param2 ?? 0)));
  const p3 = Math.max(0, Math.min(255, Math.round(cfg.param3 ?? 0)));

  if (cfg.kind === 'off') {
    out[offset] = 0x05;
    return;
  }
  if (cfg.kind === 'continuous') {
    // Continuous resistance starting at startPos (p1) with force (p2)
    out[offset] = 0x01;
    out[offset + 1] = p1;
    out[offset + 2] = p2;
    return;
  }
  if (cfg.kind === 'weapon') {
    // Section resistance snap (crisp sword cleave / bow release feel)
    // p1 = start (0..8 -> encoded bitmask), p2 = end (0..8), p3 = force (0..7)
    out[offset] = 0x25;
    const startBit = Math.max(0, Math.min(8, Math.round((p1 / 255) * 6) + 1));
    const endBit = Math.max(startBit + 1, Math.min(8, Math.round((p2 / 255) * 6) + 2));
    const mask = ((1 << (endBit - startBit)) - 1) << startBit;
    out[offset + 1] = mask & 0xff;
    out[offset + 2] = (mask >> 8) & 0xff;
    out[offset + 3] = Math.max(1, Math.min(7, Math.round((p3 / 255) * 7)));
    return;
  }
  if (cfg.kind === 'feedback') {
    // Smooth zone-based resistance
    out[offset] = 0x21;
    const startZone = Math.max(0, Math.min(9, Math.round((p1 / 255) * 8)));
    const force = Math.max(1, Math.min(8, Math.round((p2 / 255) * 8)));
    let mask = 0;
    let strengths = 0;
    for (let z = startZone; z < 10; z++) {
      mask |= 1 << z;
      if (z < 8) strengths |= (force & 0x7) << (z * 3);
    }
    out[offset + 1] = mask & 0xff;
    out[offset + 2] = (mask >> 8) & 0xff;
    out[offset + 3] = strengths & 0xff;
    out[offset + 4] = (strengths >> 8) & 0xff;
    out[offset + 5] = (strengths >> 16) & 0xff;
    return;
  }
  // 'vibration': pulsing trigger actuator
  out[offset] = 0x26;
  const startZone = Math.max(1, Math.min(9, Math.round((p1 / 255) * 7) + 1));
  const amp = Math.max(1, Math.min(8, Math.round((p2 / 255) * 8)));
  const freq = Math.max(5, Math.min(60, Math.round((p3 / 255) * 55) + 5));
  let mask = 0;
  let ampBits = 0;
  for (let z = startZone; z < 10; z++) {
    mask |= 1 << z;
    if (z < 8) ampBits |= (amp & 0x7) << (z * 3);
  }
  out[offset + 1] = mask & 0xff;
  out[offset + 2] = (mask >> 8) & 0xff;
  out[offset + 3] = ampBits & 0xff;
  out[offset + 4] = (ampBits >> 8) & 0xff;
  out[offset + 5] = (ampBits >> 16) & 0xff;
  out[offset + 9] = freq;
}

type HidNavigator = Navigator & {
  hid?: {
    getDevices: () => Promise<HIDDeviceLike[]>;
    requestDevice: (opts: { filters: Array<{ vendorId: number; productId?: number }> }) => Promise<HIDDeviceLike[]>;
    addEventListener?: (type: string, listener: (ev: { device: HIDDeviceLike }) => void) => void;
    removeEventListener?: (type: string, listener: (ev: { device: HIDDeviceLike }) => void) => void;
  };
};

interface HIDDeviceLike {
  opened: boolean;
  vendorId: number;
  productId: number;
  productName?: string;
  collections?: Array<{
    outputReports?: Array<{
      reportId?: number;
      items?: Array<{ reportCount?: number; reportSize?: number }>;
    }>;
  }>;
  open: () => Promise<void>;
  close: () => Promise<void>;
  sendReport: (reportId: number, data: BufferSource) => Promise<void>;
}

export class DualSenseHidDriver {
  private device: HIDDeviceLike | null = null;
  private isBluetooth = false;
  private usbBuffer = new Uint8Array(47);
  private btBuffer = new Uint8Array(77);
  private btFullFrame = new Uint8Array(78); // [0x31, ...btBuffer] for CRC32 calc
  private btSeq = 0;

  private strongMotor = 0;
  private weakMotor = 0;
  private lightR = 232;
  private lightG = 59;
  private lightB = 76;
  private l2Cfg: TriggerEffectConfig = { kind: 'off' };
  private r2Cfg: TriggerEffectConfig = { kind: 'off' };
  private sending = false;
  private dirty = false;
  private lastError: DualSenseHidState['error'] = null;

  public isSupported(): boolean {
    if (typeof navigator === 'undefined') return false;
    return Boolean((navigator as HidNavigator).hid);
  }

  public isBlockedByPolicy(): boolean {
    try {
      const doc = document as unknown as {
        featurePolicy?: { allowsFeature?: (f: string) => boolean };
        permissionsPolicy?: { allowsFeature?: (f: string) => boolean };
      };
      const policy = doc.permissionsPolicy ?? doc.featurePolicy;
      if (policy && typeof policy.allowsFeature === 'function') {
        return !policy.allowsFeature('hid');
      }
    } catch {
      // Ignore featurePolicy probe error
    }
    return false;
  }

  public getState(): DualSenseHidState {
    if (!this.device || !this.device.opened) {
      return {
        connected: false,
        transport: 'none',
        productName: 'Not connected',
        error: this.lastError ?? (this.isBlockedByPolicy() ? 'iframe_policy' : null),
      };
    }
    return {
      connected: true,
      transport: this.isBluetooth ? 'bluetooth' : 'usb',
      productName: this.device.productName || 'Sony DualSense',
      error: null,
    };
  }

  public async tryAutoReconnect(): Promise<boolean> {
    if (!this.isSupported() || this.isBlockedByPolicy()) return false;
    try {
      const hid = (navigator as HidNavigator).hid!;
      const devices = await hid.getDevices();
      const ds = devices.find(
        (d) => d.vendorId === SONY_VENDOR_ID && DUALSENSE_PIDS.includes(d.productId)
      );
      if (!ds) return false;
      return await this.attachDevice(ds);
    } catch {
      return false;
    }
  }

  public async requestConnect(): Promise<DualSenseHidState> {
    if (!this.isSupported()) {
      this.lastError = 'unsupported';
      return { connected: false, transport: 'none', productName: 'WebHID unavailable', error: 'unsupported' };
    }
    if (this.isBlockedByPolicy()) {
      this.lastError = 'iframe_policy';
      return { connected: false, transport: 'none', productName: 'Blocked by iframe policy', error: 'iframe_policy' };
    }
    try {
      this.lastError = null;
      const hid = (navigator as HidNavigator).hid!;
      const devices = await hid.requestDevice({
        filters: DUALSENSE_PIDS.map((productId) => ({ vendorId: SONY_VENDOR_ID, productId })),
      });
      if (devices.length > 0) {
        const ok = await this.attachDevice(devices[0]);
        if (!ok) this.lastError = 'busy';
      } else {
        this.lastError = 'cancelled';
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (name === 'SecurityError' || msg.includes('policy') || msg.includes('disallowed')) {
        this.lastError = 'iframe_policy';
      } else {
        this.lastError = 'cancelled';
      }
    }
    return this.getState();
  }

  private async attachDevice(dev: HIDDeviceLike): Promise<boolean> {
    try {
      if (!dev.opened) {
        await dev.open();
      }
      this.device = dev;
      this.isBluetooth = this.detectBluetooth(dev);
      this.flush();
      return true;
    } catch {
      this.device = null;
      return false;
    }
  }

  private detectBluetooth(dev: HIDDeviceLike): boolean {
    const reports = dev.collections?.flatMap((c) => c.outputReports ?? []) ?? [];
    // DualSense exposes Report ID 0x31 only in Bluetooth mode; USB uses Report ID 0x02
    if (reports.some((r) => r.reportId === 0x31)) return true;
    if (reports.some((r) => r.reportId === 0x02)) return false;
    return false;
  }

  public setMotors(strong: number, weak: number): void {
    const s = Math.max(0, Math.min(255, Math.round(strong)));
    const w = Math.max(0, Math.min(255, Math.round(weak)));
    if (s === this.strongMotor && w === this.weakMotor) return;
    this.strongMotor = s;
    this.weakMotor = w;
    this.flush();
  }

  public setLightbar(r: number, g: number, b: number): void {
    const nr = Math.max(0, Math.min(255, Math.round(r)));
    const ng = Math.max(0, Math.min(255, Math.round(g)));
    const nb = Math.max(0, Math.min(255, Math.round(b)));
    if (nr === this.lightR && ng === this.lightG && nb === this.lightB) return;
    this.lightR = nr;
    this.lightG = ng;
    this.lightB = nb;
    this.flush();
  }

  public setTriggers(l2: TriggerEffectConfig, r2: TriggerEffectConfig): void {
    const sameL2 =
      l2.kind === this.l2Cfg.kind && l2.param1 === this.l2Cfg.param1 && l2.param2 === this.l2Cfg.param2 && l2.param3 === this.l2Cfg.param3;
    const sameR2 =
      r2.kind === this.r2Cfg.kind && r2.param1 === this.r2Cfg.param1 && r2.param2 === this.r2Cfg.param2 && r2.param3 === this.r2Cfg.param3;
    if (sameL2 && sameR2) return;
    this.l2Cfg = { ...l2 };
    this.r2Cfg = { ...r2 };
    this.flush();
  }

  private fillCommonPayload(buf: Uint8Array, baseOffset: number): void {
    // valid_flag0: bit 0 = compatible rumble, bit 1 = haptics enable (classic rumble), bit 2 = R2 trigger, bit 3 = L2 trigger
    buf[baseOffset + 0] = 0x01 | 0x02 | 0x04 | 0x08;
    // valid_flag1: bit 2 = lightbar LED control, bit 4 = player LED control
    buf[baseOffset + 1] = 0x04 | 0x10;
    // Right motor (weak / high-freq crisp) & Left motor (strong / low-freq heavy)
    buf[baseOffset + 2] = this.weakMotor;
    buf[baseOffset + 3] = this.strongMotor;
    // Adaptive triggers: R2 at baseOffset+10 (11 bytes), L2 at baseOffset+21 (11 bytes)
    encodeTriggerEffect(buf, baseOffset + 10, this.r2Cfg);
    encodeTriggerEffect(buf, baseOffset + 21, this.l2Cfg);
    // Player LEDs & Lightbar
    buf[baseOffset + 41] = 0x02;
    buf[baseOffset + 43] = 0x01; // center player LED
    buf[baseOffset + 44] = this.lightR;
    buf[baseOffset + 45] = this.lightG;
    buf[baseOffset + 46] = this.lightB;
  }

  private flush(): void {
    if (!this.device || !this.device.opened) return;
    if (this.sending) {
      this.dirty = true;
      return;
    }
    this.sending = true;
    this.dirty = false;

    const dev = this.device;
    let sendPromise: Promise<void>;

    if (!this.isBluetooth) {
      this.usbBuffer.fill(0);
      this.fillCommonPayload(this.usbBuffer, 0);
      sendPromise = dev.sendReport(0x02, this.usbBuffer);
    } else {
      this.btBuffer.fill(0);
      this.btBuffer[0] = ((this.btSeq++ & 0x0f) << 4) | 0x02;
      this.fillCommonPayload(this.btBuffer, 1);

      this.btFullFrame[0] = 0x31;
      this.btFullFrame.set(this.btBuffer, 1);
      const crc = computeBtCrc32(this.btFullFrame, 74);
      this.btBuffer[73] = crc & 0xff;
      this.btBuffer[74] = (crc >>> 8) & 0xff;
      this.btBuffer[75] = (crc >>> 16) & 0xff;
      this.btBuffer[76] = (crc >>> 24) & 0xff;
      sendPromise = dev.sendReport(0x31, this.btBuffer);
    }

    sendPromise
      .catch(() => {
        if (this.device && !this.device.opened) {
          this.device = null;
        }
      })
      .finally(() => {
        this.sending = false;
        if (this.dirty) {
          this.flush();
        }
      });
  }

  public dispose(): void {
    if (this.device && this.device.opened) {
      this.strongMotor = 0;
      this.weakMotor = 0;
      this.l2Cfg = { kind: 'off' };
      this.r2Cfg = { kind: 'off' };
      this.flush();
      void this.device.close().catch(() => {});
    }
    this.device = null;
  }
}

export { computeBtCrc32, encodeTriggerEffect };
