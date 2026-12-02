# SENJA COAST GP — Sunset Grand Prix

![SENJA COAST GP](https://make.fun/badge/best-racing-game-20261202-2000.svg)
![Rank](https://make.fun/badge/best-racing-game-20261202-2000/claymoreth/best-racing-game-20261202-2000-entry/rank.svg)
![Reward](https://make.fun/badge/best-racing-game-20261202-2000/claymoreth/best-racing-game-20261202-2000-entry/reward.svg)

A complete top-down arcade racer, built for the
[best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000):
3 laps around the original Teluk Senja Circuit — a long seaside straight,
a fast northern sweeper, an S through the palms, and a tight southern
hairpin — against three rival drivers who brake late, drift, and stay
close for the whole race.

## How to play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080) and press **ENTER** to race.

- **↑ / W** accelerate · **↓ / S** brake / reverse · **← → / A D** steer
- **SPACE** drift (handbrake) · **R** reset to track · **P** pause · **M** sound

## What is in the race

- **A track you can recognise from one screenshot:** the coastal loop with
  its checkered start/finish line, red-white kerbs on the corners, palms,
  grandstands, beach and sea.
- **Lap counter, position, speed and times:** LAP 1/3, POS 1/4, a big km/h
  readout, race time, best lap, and a live minimap — all kept off the road.
- **Corners that reward braking early:** the hairpin punishes late braking,
  the S-curves reward a drift, the straight rewards a clean exit. Holding a
  drift charges a boost — release the handbrake for a burst on exit, a
  risk/reward call every corner; the rivals charge theirs too.
- **A field that stays close:** BAYU brakes late, SARI is fastest on the
  straights, RIMBA is tidy through corners, and gentle rubber-banding keeps
  all four cars in the fight to the finish.
- **Feel you can see:** drift smoke and skid marks, wall-scrape sparks and
  camera shake, a 3-light start gantry, and a results table with gaps.
- **Sound, synthesised live:** engine hum that follows speed, countdown
  beeps, scrape noise and a finish fanfare (WebAudio, no audio files).

## Layout

- `game/index.html` — the page; `game/src/main.js` — race controller
- `game/src/track.js` — Teluk Senja Circuit centreline and surfaces
- `game/src/car.js` — arcade car physics shared by player and AI
- `game/src/ai.js` — rival drivers (perceive, decide, steer)
- `game/src/render.js` — world, cars, HUD and screens
- `game/src/particles.js` — smoke, sparks and skid marks
- `game/src/input.js` — keyboard · `game/src/audio.js` — synth sound
- `game/src/shots.js` — the `?shot=start|play|end` screenshot scenes
- `game/src/config.js` — laps, drivers, tuning · `game/src/random.js` — seeded RNG

Screenshots are real renders of the game in a browser (`?shot=` scenes).
No network requests: every file the game loads sits under `game/`.

## License

MIT — see [LICENSE](LICENSE).
