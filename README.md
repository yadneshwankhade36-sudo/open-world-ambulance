# NEON AMBULANCE — Night City Rescue

An open-world night-shift ambulance game in a procedural Japanese megacity.
three.js r187, no build step, no external assets.

## Play

Open `index.html` through any local web server (ES modules need `http://`, not `file://`):

```bash
cd open-world-ambulance
python3 -m http.server 8100
```

then visit <http://localhost:8100/>.

## Controls

| Key | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `Shift` | Boost (drains the cyan bar) |
| `Space` | Handbrake |
| `P` | Pause |
| `Q` | Toggle cinematic bloom + shadows |
| `F` | Siren on/off (auto with patients aboard) |
| `R` | Respawn / reset the ambulance |
| `M` | Mute |

On touch devices the on-screen gas, brake, boost and steering pads appear
automatically.

## The shift

1. Two patients are marked by green beacons somewhere in the city.
2. Drive to a beacon and **stop** inside the ring to load the patient.
3. With both aboard, the mission switches to the hospital drop-off pad.
4. Deliver before the 3:00 timer runs out; every second left pays a bonus.
5. A successful delivery also services the ambulance back to full HP.
6. Shifts chain forever: patients respawn and the clock tops back up.

## The city

- 12 named districts (Shinjuku, Shibuya, Akihabara, Ginza …), each with its own
  building tint and neon colour.
- A river splits the map; three lit bridges are the only crossings.
- Moving traffic cars, 140 pedestrians, food stalls, vending machines, street
  lamps, neon signs and a lit hospital.
- NPCs are not props: they walk, pause, turn around, use the zebra crossings on
  the green phase, flee the kerb when your siren approaches, and get knocked
  down if you hit them (with an HP penalty). They have bodies, heads and
  swinging/raised arms.
- Traffic runs to red/green signals at the crossroads, queues at the line,
  slows for a siren and has wheels and lights; the ambulance light bar casts
  real red/blue light.
- Mission calls name the district, and each successful delivery repairs the
  ambulance.
- Fully procedural: every texture is painted on a canvas at load time, the
  engine, siren and UI sounds are synthesised with WebAudio.

## Performance

- Everything repeated is an `InstancedMesh` (buildings, windows, neon, stalls,
  lamps, traffic, pedestrians).
- Bloom runs at half resolution; shadows are 1024².
- Adaptive resolution lowers the pixel ratio on slow GPUs and raises it again
  when there is headroom.
- If a driver drops the WebGL context, the game switches itself to the cheap
  path (no bloom/shadows) and keeps the shift running; rendering resumes when
  the context returns.
