use wasm_bindgen::prelude::*;
use js_sys::Float32Array;

const MAX_BULLETS: usize = 4000;
const MAX_ENEMIES: usize = 1500;
const MAX_OBSTACLES: usize = 128;
const MAX_HIT_EVENTS: usize = 1000;

const GRID_CELL_SIZE: f32 = 2.0;
const GRID_DIM: usize = 50; // Covers [-50..+50] arena
const GRID_TOTAL_CELLS: usize = GRID_DIM * GRID_DIM;
const ARENA_OFFSET: f32 = 50.0;

#[derive(Clone, Copy)]
pub struct Obstacle {
    pub x: f32,
    pub z: f32,
    pub radius: f32,
    pub blocks_projectiles: bool,
    pub active: bool,
}

#[derive(Clone, Copy)]
pub struct Bullet {
    pub x: f32,
    pub z: f32,
    pub vx: f32,
    pub vz: f32,
    pub radius: f32,
    pub damage: f32,
    pub lifetime: f32,
    pub pierce: i32,
    pub bounces: i32,
    pub crit_type: u8,
    pub is_player: bool,
    pub is_rolling_log: bool,
    pub active: bool,
}

#[derive(Clone, Copy)]
pub struct Enemy {
    pub id: u32,
    pub x: f32,
    pub z: f32,
    pub radius: f32,
    pub hp: f32,
    pub max_hp: f32,
    pub speed: f32,
    pub enemy_type: u8,
    pub hit_flash: f32,
    pub shoot_timer: f32,
    pub charge_timer: f32,
    pub charge_vx: f32,
    pub charge_vz: f32,
    pub buff_flags: f32,
    pub active: bool,
}

#[wasm_bindgen]
pub struct PhysicsWorld {
    bullets: Vec<Bullet>,
    enemies: Vec<Enemy>,
    obstacles: Vec<Obstacle>,
    arena_radius: f32,

    bullet_render_data: Vec<f32>,
    enemy_render_data: Vec<f32>,
    death_events: Vec<f32>, // [x, z, enemy_type, killed_by_boss_flag]
    hit_events: Vec<f32>,   // [x, z, damage, crit_type]

    grid_heads: Vec<i32>,
    grid_next: Vec<i32>,

    pub player_damage_taken: f32,
    pub total_active_bullets: u32,
    pub total_active_enemies: u32,
    pub death_count: u32,
    pub hit_count: u32,
    next_enemy_id: u32,
}

#[wasm_bindgen]
pub fn init_physics() -> String {
    "Wasm Physics Engine v0.6: Spatial Grid + Obstacles + Knight Shield + Sahur".into()
}

fn spawn_bullet_internal(
    bullets: &mut [Bullet],
    x: f32, z: f32,
    vx: f32, vz: f32,
    radius: f32,
    damage: f32,
    lifetime: f32,
    pierce: i32,
    bounces: i32,
    crit_type: u8,
    is_player: bool,
    is_rolling_log: bool,
) -> bool {
    for b in bullets.iter_mut() {
        if !b.active {
            b.x = x;
            b.z = z;
            b.vx = vx;
            b.vz = vz;
            b.radius = radius;
            b.damage = damage;
            b.lifetime = lifetime;
            b.pierce = pierce;
            b.bounces = bounces;
            b.crit_type = crit_type;
            b.is_player = is_player;
            b.is_rolling_log = is_rolling_log;
            b.active = true;
            return true;
        }
    }
    false
}

fn resolve_actor_obstacles(x: &mut f32, z: &mut f32, radius: f32, obstacles: &[Obstacle], arena_radius: f32) {
    for obs in obstacles.iter() {
        if !obs.active {
            continue;
        }
        let dx = *x - obs.x;
        let dz = *z - obs.z;
        let min_d = radius + obs.radius;
        let dist_sq = dx * dx + dz * dz;
        if dist_sq < min_d * min_d {
            let dist = dist_sq.sqrt();
            if dist > 0.0001 {
                let push = min_d - dist;
                *x += (dx / dist) * push;
                *z += (dz / dist) * push;
            } else {
                *x += min_d;
            }
        }
    }
    let max_r = (arena_radius - radius).max(2.0);
    let r_sq = (*x) * (*x) + (*z) * (*z);
    if r_sq > max_r * max_r {
        let r = r_sq.sqrt();
        *x = (*x / r) * max_r;
        *z = (*z / r) * max_r;
    }
}

#[wasm_bindgen]
impl PhysicsWorld {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self {
            bullets: vec![
                Bullet {
                    x: 0.0, z: 0.0, vx: 0.0, vz: 0.0,
                    radius: 0.0, damage: 0.0, lifetime: 0.0,
                    pierce: 0, bounces: 0, crit_type: 0,
                    is_player: true, is_rolling_log: false, active: false,
                };
                MAX_BULLETS
            ],
            enemies: vec![
                Enemy {
                    id: 0, x: 0.0, z: 0.0, radius: 0.0,
                    hp: 0.0, max_hp: 0.0, speed: 0.0,
                    enemy_type: 0, hit_flash: 0.0, shoot_timer: 1.5,
                    charge_timer: 0.0, charge_vx: 0.0, charge_vz: 0.0,
                    buff_flags: 0.0, active: false,
                };
                MAX_ENEMIES
            ],
            obstacles: vec![
                Obstacle {
                    x: 0.0, z: 0.0, radius: 0.0, blocks_projectiles: false, active: false,
                };
                MAX_OBSTACLES
            ],
            arena_radius: 42.0,
            bullet_render_data: vec![0.0; MAX_BULLETS * 4],
            enemy_render_data: vec![0.0; MAX_ENEMIES * 8],
            death_events: vec![0.0; MAX_ENEMIES * 4],
            hit_events: vec![0.0; MAX_HIT_EVENTS * 4],
            grid_heads: vec![-1; GRID_TOTAL_CELLS],
            grid_next: vec![-1; MAX_ENEMIES],
            player_damage_taken: 0.0,
            total_active_bullets: 0,
            total_active_enemies: 0,
            death_count: 0,
            hit_count: 0,
            next_enemy_id: 1,
        }
    }

    pub fn set_arena_radius(&mut self, r: f32) {
        self.arena_radius = r.clamp(12.0, ARENA_OFFSET);
    }

    pub fn clear_obstacles(&mut self) {
        for o in self.obstacles.iter_mut() {
            o.active = false;
        }
    }

    pub fn add_obstacle(&mut self, x: f32, z: f32, radius: f32, blocks_projectiles: bool) -> bool {
        for o in self.obstacles.iter_mut() {
            if !o.active {
                o.x = x;
                o.z = z;
                o.radius = radius;
                o.blocks_projectiles = blocks_projectiles;
                o.active = true;
                return true;
            }
        }
        false
    }

    pub fn spawn_bullet(
        &mut self,
        x: f32, z: f32,
        vx: f32, vz: f32,
        radius: f32,
        damage: f32,
        lifetime: f32,
        pierce: i32,
        bounces: i32,
        crit_type: u8,
        is_player: bool,
    ) -> bool {
        spawn_bullet_internal(
            &mut self.bullets,
            x, z, vx, vz, radius, damage, lifetime, pierce, bounces, crit_type, is_player, false,
        )
    }

    pub fn spawn_enemy(&mut self, enemy_type: u8, x: f32, z: f32, hp: f32, speed: f32, radius: f32) -> u32 {
        for e in self.enemies.iter_mut() {
            if !e.active {
                let id = self.next_enemy_id;
                self.next_enemy_id += 1;
                e.id = id;
                e.x = x;
                e.z = z;
                e.radius = radius;
                e.hp = hp;
                e.max_hp = hp;
                e.speed = speed;
                e.enemy_type = enemy_type;
                e.hit_flash = 0.0;
                e.shoot_timer = 1.0 + (id % 10) as f32 * 0.15;
                e.charge_timer = 1.8;
                e.charge_vx = 0.0;
                e.charge_vz = 0.0;
                e.buff_flags = 0.0;
                e.active = true;
                return id;
            }
        }
        0
    }

    fn get_cell_index(x: f32, z: f32) -> Option<usize> {
        let gx = ((x + ARENA_OFFSET) / GRID_CELL_SIZE).floor() as i32;
        let gz = ((z + ARENA_OFFSET) / GRID_CELL_SIZE).floor() as i32;
        if gx >= 0 && gx < GRID_DIM as i32 && gz >= 0 && gz < GRID_DIM as i32 {
            Some((gx as usize) + (gz as usize) * GRID_DIM)
        } else {
            None
        }
    }

    pub fn step(&mut self, dt: f32, player_x: f32, player_z: f32, player_radius: f32) {
        self.player_damage_taken = 0.0;
        self.death_count = 0;
        self.hit_count = 0;

        self.grid_heads.fill(-1);
        let mut active_enemies = 0;
        let mut enemy_shots: Vec<(f32, f32, f32, f32, f32, f32, i32, i32, bool)> = Vec::new();

        let mut defense_auras: Vec<(f32, f32)> = Vec::new();
        let mut speed_auras: Vec<(f32, f32)> = Vec::new();
        let mut attack_auras: Vec<(f32, f32)> = Vec::new();

        for e in self.enemies.iter() {
            if e.active {
                if e.enemy_type == 6 {
                    defense_auras.push((e.x, e.z));
                } else if e.enemy_type == 7 {
                    speed_auras.push((e.x, e.z));
                } else if e.enemy_type == 8 {
                    attack_auras.push((e.x, e.z));
                }
            }
        }

        // 1. Поведение врагов + коллизия с препятствиями
        for i in 0..MAX_ENEMIES {
            if self.enemies[i].active {
                active_enemies += 1;
                let e = &mut self.enemies[i];

                if e.hit_flash > 0.0 {
                    e.hit_flash -= dt;
                }

                e.buff_flags = 0.0;
                let mut current_speed = e.speed;
                let mut attack_mult = 1.0;

                for &(ax, az) in &defense_auras {
                    let adx = e.x - ax;
                    let adz = e.z - az;
                    if (adx * adx + adz * adz) <= 64.0 {
                        e.buff_flags = 1.0;
                        break;
                    }
                }
                for &(ax, az) in &speed_auras {
                    let adx = e.x - ax;
                    let adz = e.z - az;
                    if (adx * adx + adz * adz) <= 64.0 {
                        current_speed *= 1.6;
                        e.buff_flags = 2.0;
                        break;
                    }
                }
                for &(ax, az) in &attack_auras {
                    let adx = e.x - ax;
                    let adz = e.z - az;
                    if (adx * adx + adz * adz) <= 64.0 {
                        attack_mult = 1.5;
                        e.buff_flags = 4.0;
                        break;
                    }
                }

                let dx = player_x - e.x;
                let dz = player_z - e.z;
                let dist = (dx * dx + dz * dz).sqrt();

                if e.enemy_type == 3 {
                    if dist > 8.5 && dist > 0.1 {
                        e.x += (dx / dist) * current_speed * dt;
                        e.z += (dz / dist) * current_speed * dt;
                    } else if dist < 5.0 && dist > 0.1 {
                        e.x -= (dx / dist) * current_speed * dt * 0.7;
                        e.z -= (dz / dist) * current_speed * dt * 0.7;
                    }
                    e.shoot_timer -= dt * attack_mult;
                    if e.shoot_timer <= 0.0 && dist < 17.0 && dist > 0.1 {
                        e.shoot_timer = 2.4;
                        let bullet_speed = 9.0;
                        enemy_shots.push((
                            e.x, e.z,
                            (dx / dist) * bullet_speed,
                            (dz / dist) * bullet_speed,
                            0.24, 10.0, 0, 0, false,
                        ));
                    }
                } else if e.enemy_type == 4 {
                    if e.charge_timer > 0.0 {
                        e.charge_timer -= dt;
                        if dist > 0.1 {
                            e.x += (dx / dist) * current_speed * dt;
                            e.z += (dz / dist) * current_speed * dt;
                        }
                        if e.charge_timer <= 0.0 && dist >= 6.0 && dist <= 15.0 {
                            e.charge_timer = -0.85;
                            let charge_spd = e.speed * 2.9;
                            e.charge_vx = (dx / dist) * charge_spd;
                            e.charge_vz = (dz / dist) * charge_spd;
                        }
                    } else {
                        e.charge_timer += dt;
                        e.x += e.charge_vx * dt;
                        e.z += e.charge_vz * dt;
                        if e.charge_timer >= 0.0 {
                            e.charge_timer = 2.5;
                        }
                    }
                } else if e.enemy_type == 9 {
                    if dist > 0.1 {
                        e.x += (dx / dist) * current_speed * dt;
                        e.z += (dz / dist) * current_speed * dt;
                    }
                    e.shoot_timer -= dt;
                    if e.shoot_timer <= 0.0 {
                        e.shoot_timer = 2.2;
                        for k in 0..12 {
                            let angle = (k as f32) * (std::f32::consts::PI * 2.0 / 12.0);
                            let spd = 7.5;
                            enemy_shots.push((
                                e.x, e.z,
                                angle.cos() * spd, angle.sin() * spd,
                                0.28, 14.0, 0, 0, false,
                            ));
                        }
                    }
                } else if e.enemy_type == 10 {
                    let phase2 = e.hp <= (e.max_hp * 0.5);
                    let boss_speed = if phase2 { current_speed * 1.3 } else { current_speed };
                    if dist > 0.1 {
                        e.x += (dx / dist) * boss_speed * dt;
                        e.z += (dz / dist) * boss_speed * dt;
                    }
                    e.shoot_timer -= dt;
                    if e.shoot_timer <= 0.0 {
                        e.shoot_timer = if phase2 { 1.6 } else { 2.4 };
                        let log_angle = (player_z - e.z).atan2(player_x - e.x);
                        let log_spd = 14.0;
                        enemy_shots.push((
                            e.x, e.z,
                            log_angle.cos() * log_spd, log_angle.sin() * log_spd,
                            0.75, 25.0, 5, 0, true,
                        ));
                        for k in 0..8 {
                            let ring_ang = (k as f32) * (std::f32::consts::PI * 2.0 / 8.0);
                            let spd = 6.0;
                            enemy_shots.push((
                                e.x, e.z,
                                ring_ang.cos() * spd, ring_ang.sin() * spd,
                                0.35, 18.0, 0, 0, false,
                            ));
                        }
                    }
                } else if dist > 0.1 {
                    e.x += (dx / dist) * current_speed * dt;
                    e.z += (dz / dist) * current_speed * dt;
                }

                // Obstacle pushout for every active enemy
                resolve_actor_obstacles(&mut e.x, &mut e.z, e.radius, &self.obstacles, self.arena_radius);

                if dist < (e.radius + player_radius) {
                    let mut contact_dps = 12.0;
                    if e.enemy_type == 4 { contact_dps = 18.0; }
                    if e.enemy_type == 5 { contact_dps = 22.0; }
                    if e.enemy_type == 9 { contact_dps = 25.0; }
                    if e.enemy_type == 10 { contact_dps = 40.0; }
                    self.player_damage_taken += contact_dps * attack_mult * dt;
                }

                if let Some(cell) = Self::get_cell_index(e.x, e.z) {
                    self.grid_next[i] = self.grid_heads[cell];
                    self.grid_heads[cell] = i as i32;
                } else {
                    self.grid_next[i] = -1;
                }
            }
        }
        self.total_active_enemies = active_enemies;

        for (sx, sz, svx, svz, s_rad, s_dmg, s_bounces, s_pierce, is_log) in enemy_shots {
            spawn_bullet_internal(
                &mut self.bullets,
                sx, sz, svx, svz,
                s_rad, s_dmg, if is_log { 8.0 } else { 4.5 }, s_pierce, s_bounces, 0, false, is_log,
            );
        }

        // 2. Взаимное уничтожение пуль (кроме катающегося бревна)
        let mut enemy_bullet_indices = Vec::with_capacity(256);
        for (idx, b) in self.bullets.iter().enumerate() {
            if b.active && !b.is_player && !b.is_rolling_log {
                enemy_bullet_indices.push(idx);
            }
        }

        for p_idx in 0..MAX_BULLETS {
            if !self.bullets[p_idx].active || !self.bullets[p_idx].is_player {
                continue;
            }
            for &e_idx in &enemy_bullet_indices {
                if !self.bullets[e_idx].active {
                    continue;
                }
                let b_dx = self.bullets[p_idx].x - self.bullets[e_idx].x;
                let b_dz = self.bullets[p_idx].z - self.bullets[e_idx].z;
                let r_sum = self.bullets[p_idx].radius + self.bullets[e_idx].radius;
                if (b_dx * b_dx + b_dz * b_dz) <= (r_sum * r_sum) {
                    self.bullets[e_idx].active = false;
                    if self.bullets[p_idx].pierce > 0 {
                        self.bullets[p_idx].pierce -= 1;
                    } else if self.bullets[p_idx].pierce == 0 {
                        self.bullets[p_idx].active = false;
                        break;
                    }
                }
            }
        }

        // 3. Симуляция пуль, коллизия с препятствиями и щитом Рыцаря
        let mut active_bullets = 0;
        let mut b_idx = 0;

        for b in self.bullets.iter_mut() {
            if !b.active {
                continue;
            }

            b.lifetime -= dt;
            if b.lifetime <= 0.0 {
                b.active = false;
                continue;
            }

            b.x += b.vx * dt;
            b.z += b.vz * dt;

            // Obstacle bounce or stop
            let mut hit_obstacle = false;
            for obs in self.obstacles.iter() {
                if !obs.active || !obs.blocks_projectiles {
                    continue;
                }
                let odx = b.x - obs.x;
                let odz = b.z - obs.z;
                let min_d = b.radius + obs.radius;
                if odx * odx + odz * odz <= min_d * min_d {
                    if b.bounces > 0 {
                        let d = (odx * odx + odz * odz).sqrt().max(0.001);
                        let nx = odx / d;
                        let nz = odz / d;
                        let dot = b.vx * nx + b.vz * nz;
                        if dot < 0.0 {
                            b.vx -= 2.0 * dot * nx;
                            b.vz -= 2.0 * dot * nz;
                            b.bounces -= 1;
                        }
                    } else {
                        hit_obstacle = true;
                    }
                    break;
                }
            }
            if hit_obstacle {
                b.active = false;
                continue;
            }

            let dist_center = (b.x * b.x + b.z * b.z).sqrt();
            if dist_center > self.arena_radius {
                if b.bounces > 0 {
                    let nx = -b.x / dist_center;
                    let nz = -b.z / dist_center;
                    let dot = b.vx * nx + b.vz * nz;
                    if dot < 0.0 {
                        b.vx -= 2.0 * dot * nx;
                        b.vz -= 2.0 * dot * nz;
                    }
                    b.bounces -= 1;
                } else {
                    b.active = false;
                    continue;
                }
            }

            if b.is_player {
                let gx = ((b.x + ARENA_OFFSET) / GRID_CELL_SIZE).floor() as i32;
                let gz = ((b.z + ARENA_OFFSET) / GRID_CELL_SIZE).floor() as i32;
                let mut bullet_consumed = false;

                'grid_loop: for ox in -1..=1 {
                    for oz in -1..=1 {
                        let cx = gx + ox;
                        let cz = gz + oz;
                        if cx >= 0 && cx < GRID_DIM as i32 && cz >= 0 && cz < GRID_DIM as i32 {
                            let cell = (cx as usize) + (cz as usize) * GRID_DIM;
                            let mut enemy_idx = self.grid_heads[cell];

                            while enemy_idx != -1 {
                                let e = &mut self.enemies[enemy_idx as usize];
                                if e.active {
                                    let edx = b.x - e.x;
                                    let edz = b.z - e.z;
                                    let r_sum = b.radius + e.radius;
                                    if (edx * edx + edz * edz) <= (r_sum * r_sum) {
                                        if e.enemy_type == 5 {
                                            let look_x = player_x - e.x;
                                            let look_z = player_z - e.z;
                                            let look_len = (look_x * look_x + look_z * look_z).sqrt();
                                            if look_len > 0.01 {
                                                let nx = look_x / look_len;
                                                let nz = look_z / look_len;
                                                let dot = (edx * nx + edz * nz) / r_sum.max(0.1);
                                                if dot > 0.25 {
                                                    e.hit_flash = 0.08;
                                                    bullet_consumed = true;
                                                    break 'grid_loop;
                                                }
                                            }
                                        }

                                        let mut incoming_damage = b.damage;
                                        if e.buff_flags == 1.0 {
                                            incoming_damage *= 0.6;
                                        }
                                        e.hp -= incoming_damage;
                                        e.hit_flash = 0.1;

                                        let h_idx = (self.hit_count as usize) * 4;
                                        if h_idx + 3 < self.hit_events.len() {
                                            self.hit_events[h_idx] = e.x;
                                            self.hit_events[h_idx + 1] = e.z;
                                            self.hit_events[h_idx + 2] = incoming_damage;
                                            self.hit_events[h_idx + 3] = b.crit_type as f32;
                                            self.hit_count += 1;
                                        }

                                        if e.hp <= 0.0 {
                                            e.active = false;
                                            let d_idx = (self.death_count as usize) * 4;
                                            if d_idx + 3 < self.death_events.len() {
                                                self.death_events[d_idx] = e.x;
                                                self.death_events[d_idx + 1] = e.z;
                                                self.death_events[d_idx + 2] = e.enemy_type as f32;
                                                self.death_events[d_idx + 3] = 0.0; // killed by player
                                                self.death_count += 1;
                                            }
                                        }

                                        if b.pierce > 0 {
                                            b.pierce -= 1;
                                        } else if b.pierce == 0 {
                                            bullet_consumed = true;
                                            break 'grid_loop;
                                        }
                                    }
                                }
                                enemy_idx = self.grid_next[enemy_idx as usize];
                            }
                        }
                    }
                }

                if bullet_consumed {
                    b.active = false;
                    continue;
                }
            } else {
                // Rolling log also splashes mobs with zero drops (anti-exploit)
                if b.is_rolling_log {
                    let gx = ((b.x + ARENA_OFFSET) / GRID_CELL_SIZE).floor() as i32;
                    let gz = ((b.z + ARENA_OFFSET) / GRID_CELL_SIZE).floor() as i32;
                    for ox in -1..=1 {
                        for oz in -1..=1 {
                            let cx = gx + ox;
                            let cz = gz + oz;
                            if cx >= 0 && cx < GRID_DIM as i32 && cz >= 0 && cz < GRID_DIM as i32 {
                                let cell = (cx as usize) + (cz as usize) * GRID_DIM;
                                let mut enemy_idx = self.grid_heads[cell];
                                while enemy_idx != -1 {
                                    let e = &mut self.enemies[enemy_idx as usize];
                                    if e.active && e.enemy_type != 10 {
                                        let edx = b.x - e.x;
                                        let edz = b.z - e.z;
                                        let r_sum = b.radius + e.radius;
                                        if edx * edx + edz * edz <= r_sum * r_sum {
                                            e.hp -= b.damage * dt * 6.0;
                                            if e.hp <= 0.0 {
                                                e.active = false;
                                                let d_idx = (self.death_count as usize) * 4;
                                                if d_idx + 3 < self.death_events.len() {
                                                    self.death_events[d_idx] = e.x;
                                                    self.death_events[d_idx + 1] = e.z;
                                                    self.death_events[d_idx + 2] = e.enemy_type as f32;
                                                    self.death_events[d_idx + 3] = 1.0; // killed_by_boss -> ZERO drop!
                                                    self.death_count += 1;
                                                }
                                            }
                                        }
                                    }
                                    enemy_idx = self.grid_next[enemy_idx as usize];
                                }
                            }
                        }
                    }
                }

                let pdx = b.x - player_x;
                let pdz = b.z - player_z;
                let pr_sum = b.radius + player_radius;
                if (pdx * pdx + pdz * pdz) <= (pr_sum * pr_sum) {
                    self.player_damage_taken += b.damage;
                    if !b.is_rolling_log {
                        b.active = false;
                        continue;
                    }
                }
            }

            let offset = b_idx * 4;
            self.bullet_render_data[offset] = b.x;
            self.bullet_render_data[offset + 1] = b.z;
            self.bullet_render_data[offset + 2] = b.radius;
            self.bullet_render_data[offset + 3] = if b.is_player { 1.0 } else { 0.0 };

            b_idx += 1;
            active_bullets += 1;
        }
        self.total_active_bullets = active_bullets;

        let mut e_idx = 0;
        for e in self.enemies.iter() {
            if e.active {
                let offset = e_idx * 8;
                self.enemy_render_data[offset] = e.x;
                self.enemy_render_data[offset + 1] = e.z;
                self.enemy_render_data[offset + 2] = e.radius;
                self.enemy_render_data[offset + 3] = e.hp;
                self.enemy_render_data[offset + 4] = e.max_hp;
                self.enemy_render_data[offset + 5] = e.enemy_type as f32;
                self.enemy_render_data[offset + 6] = e.hit_flash;
                self.enemy_render_data[offset + 7] = e.buff_flags;
                e_idx += 1;
            }
        }
    }

    pub fn get_bullets_render_view(&self) -> Float32Array {
        unsafe {
            let len = (self.total_active_bullets as usize) * 4;
            Float32Array::view(&self.bullet_render_data[0..len])
        }
    }

    pub fn get_enemies_render_view(&self) -> Float32Array {
        unsafe {
            let len = (self.total_active_enemies as usize) * 8;
            Float32Array::view(&self.enemy_render_data[0..len])
        }
    }

    pub fn get_death_events_view(&self) -> Float32Array {
        unsafe {
            let len = (self.death_count as usize) * 4;
            Float32Array::view(&self.death_events[0..len])
        }
    }

    pub fn get_hit_events_view(&self) -> Float32Array {
        unsafe {
            let len = (self.hit_count as usize) * 4;
            Float32Array::view(&self.hit_events[0..len])
        }
    }
}
