# Rapper Man: technical plan and phase status

## What the environment allows
- **Runs in a web browser** (PC and phones) using three.js (WebGL) in plain JavaScript modules. There's no build step, and it can be hosted as a Claude artifact.
- **No AI music generation is available.** There's no music model or service here, so the game will **import MP3/WAV files** (Phase 2). It can also make simple **procedural beats** with the browser's WebAudio. Those are real synthesized loops, not AI songs, and they'll be labeled that way. Full AI songs or vocals would need an outside paid service such as an AI music API. That's possible later if you choose one.
- **Voice:** there's no voice synthesis, and the hosted page can't use the microphone, so in-game vocal recording isn't possible there. Imported songs carry the vocals.
- **Saves** stay on the device (localStorage plus an IndexedDB mirror). When the game is hosted as an artifact and the player is signed in, there's also a private cloud copy. Backups can be exported and imported to move between devices.

## Architecture (one module per system)
| Folder | Systems |
|---|---|
| `src/core` | game state (single save-able object), event bus, seeded RNG |
| `src/systems` | save/load (4 slots), calendar & aging, money/rent, needs |
| `src/data` | cities, districts, homes, options, **your artist roster** (`roster.js`) |
| `src/character` | block-style avatar builder (Football Man kit style, extended) |
| `src/world` | city generator, interiors, procedural textures, merged-geometry builder |
| `src/player` | input (keyboard/mouse, controller, touch), movement, camera |
| `src/npc` | citizens, pedestrians, traffic, dialogue/memory |
| `src/ui` | HUD/minimap, creator, panels |

## The 12.56-million-artist plan (Phase 3)
- **Identity is never stored, it's computed.** Artist #N's name, hometown, genre and so on come from `WORLD_POPULATION_SEED` plus N. Every save on every device has the same artists, and nobody's identity ever changes.
- **Three levels of simulation, all running in a background Web Worker:**
  1. **Top ~300,000:** compact numbers in typed arrays (popularity, momentum, streams, followers, tier, genre). Updated every game week, with seeded events: releases, viral hits, flops, label moves, retirements and comebacks.
  2. **Everyone else (~12.26M):** a career curve computed from (id, week) plus a small set of stored changes. They age, rise and fall every week without needing a stored row. Any who break past the visible threshold get promoted into level 1.
  3. **Relevant artists** (on charts, met, searched or collaborating) get full profiles generated on demand and saved.
- **Ranks across the whole population:** a score histogram (thousands of bins) gives anyone's exact global rank, the player's included (for example #2,481,903), without sorting 12.56 million rows. The top 300k are sorted exactly.
- **Saving:** only the changed state (level-1 arrays plus stored changes) goes to IndexedDB. It's a few MB, too big for localStorage, so the small save keeps a pointer and checksum.
- **Your roster** is placed at the top of its tiers and lists. Membership is fixed, the order inside each list is shuffled per save, and every unspecified number is randomized for the tier. The fixed exception is T. Swizz at 500M fans.

## Death, health and shootouts (owner's rules; built in Phase 6)
- **Dead artists:** Multi-Pack, Big Langston, GG Jahfrey and Juicy Earth are `deceased: true` in `roster.js`. Their legacy stays in the rankings and GOAT lists and their catalogues keep streaming. They're never active in the world.
- **Who can die of what:** characters based on real artists (`REAL_BASED` in `roster.js`) only die of natural causes or old age in the background simulation. Everyone else can die of anything (overdose, shooting, crash, helicopter crash) at a deliberately low rate: 1 in 10,000 per year, so roughly one death every 10 years among the top 1,000 artists. Natural deaths rise with age.
- **Real-based characters in the world:** they're loosely based on the real artist's sound, style and personality, never real photos or real private details. The crime system treats them like anyone else, with extra police heat for a famous victim. There are no special missions targeting them.
- **Permanent death:** if the player dies, that save slot is marked deceased with a career summary and can't be continued.
- **Very hard to kill the player:** a health bar shown in combat, high damage resistance, regeneration out of combat, and a downed stage before death. NPC enemies go down much faster.
- **Guns:** detailed models (slide, barrel, sights, grip, magazine, muzzle flash) with aim, recoil, reload, hit-reaction and fall animations. Investigations stay abstract and game-focused.
- **Mobile aiming works like Fortnite mobile:** you aim, and it fires automatically while an enemy is under the crosshair. Auto-fire can be turned off in settings.
- **Shootouts only happen where they make sense** (mostly the hood and some industrial or nightlife spots, late at night, rivals). They're rare unless the player starts them.
- **Getting caught (owner's rules):** you only get caught if someone *sees* the crime. Each NPC with a clear line of sight when it happens is a witness, and police who see it themselves always count. Being a snitch is a fixed trait of each person. In the hood, **0.5%** of people snitch on ordinary crimes (fights, robbery, illegal deals) and **15%** on murder. Everywhere else it's **7%** for ordinary crimes and **83%** for murder (`src/systems/witness.js`). No witnesses means no case, but there's no gameplay for hiding evidence.
- **Arrest and court:** a snitch or police sighting raises heat. Police then come looking, and you can be arrested. Sentences depend on the crime and your record, and money for a lawyer can shorten them.
- **Prison:** a real place you serve time in, not a "game over" screen. Time passes faster inside. You can write lyrics in your cell, work prison jobs, use the yard and make or lose contacts. The rap world keeps moving while you're away: fans drift off, though some genres gain street cred. You're released when the sentence ends, and the conviction stays on your record.
- Save fields `player.health`, `player.alive` and `player.causeOfDeath` already exist, so saves made now stay compatible.

## Rap genres (owner's list)
Mumble, Old-School, Lyricist, Trap, Drill, Emo, Melodic, Southern, Pop, Twerk, Meme, Slab and Christian Rap (13). Slab Rap is its own genre (Houston: chopped and screwed, slowed down, slab and car culture), and Southern Rap stays as well.

## Career tiers (owner's numbers)
Unknown 100,000 · Underground 35,000 · Up-and-Coming 5,000 · Breakout 1,500 · Well-Known 1,000 · Famous 350 · Great 100 · All-Timers 50 · GOAT 12 (owner's list only; others join only by hitting GOAT-level thresholds). Total 143,012 rappers. Stalled Breakout artists fall back to Up-and-Coming, and stalled Up-and-Comers fall back to Underground. Underground is a floor: nobody who reaches it drops back to Unknown, since they keep a minimum fanbase.

## Time and simming (owner's choice)
- **Clock:** a full game day is 15 real minutes (1 real second = 1.6 game minutes). The clock follows real elapsed time, even on slow devices. Sleep whenever you want.
- **Sim (Phase 2):** sim to the next event, a week or a month, with a focus. Random things can happen while simming. Doing things live is more likely to succeed.
- **Agenda:** shows, studio bookings, label deadlines, release dates, parties and court dates, with reminders.

## Concert rhythm game (owner's design; Phase 5)
- Fortnite Festival / Guitar Hero style: notes scroll down lanes in time with your song, and the lyric for each line shows as you perform it.
- **Controller:** A, B, X, Y. **Keyboard:** D, F, J, K. **Touch:** four pads.
- **Easy mode** (its own setting): any button counts, and only the timing matters.
- **Grades:** Terrible, Poor, Average, Good, Great, Perfect. They affect crowd hype, pay, new fans, reputation and future bookings.
- **Simming a concert** is allowed: the result is based on your skill and popularity plus some randomness, and comes out a bit below a good live performance.

## Genre popularity (owner's 2026 starting ranks)
Very High: Trap, Melodic, Mumble, Pop. High: Twerk, Drill, Southern. Moderate: Old-School, Lyricist, Christian. Low: Emo, Meme, Slab.
Scores move every week (momentum, rare surges and declines, slow pull back to the middle). Player releases push their genre. Regional popularity is tracked per city.
Phase 3 adds NPC-driven trends, artists copying the player's sound, and new subgenres that are only recognized once a real movement of artists forms. The original 13 always stay.

## Music (Phase 2)
- **No rhyme scoring.** The owner asked for it to be all-or-nothing, so the editor tracks only bars and words (16-bar verses, 75-word minimum).
- **Song quality** comes from a hidden reception roll per song (taste/luck), the beat, the studio mix and how complete the song is. Word count alone does nothing past the minimum.
- **AI writer:** Claude writes full lyrics from a main topic (flex, love, heartbreak, emo, bedroom, diss, street, faith and more) or a custom idea. Players can always write their own instead.
- **Audio:** a procedural beat for each genre and mood, plus a demo vocal where an AI voice reads the lyrics over the beat (spoken, not rapped). For real vocals, import MP3/WAV made elsewhere (stored on that device only).
- **Diss tracks:** aim at anyone. 2+ tiers above you: they ignore it. 1 tier above: extra buzz and they always respond (fire back, call you out, or brush it off). NPCs also start beef with the player, and their diss tracks can be heard and answered.

## Phase status
**Phase 1 (playable foundation): built and tested.**
**Phase 2 (music career): built and tested.** Studios (home, block, pro), producers and beats, lyrics editor, AI writer, demo vocal, imports, singles/EPs/mixtapes/albums, daily streams, fans, followers, royalties, certifications, playlists, sim week/month with focus, diss tracks and beef, genre popularity.
**Phase 3 (music industry): built and tested.** 12.56M artists (seeded, same names every save), weekly background careers, worldwide/rapper/genre ranks for everyone incl. the player, top-300,000 board, search, charts (Global, Hot 100, 7 genre charts), labels and contracts, features, agents, Rapper Level 1-100, dynamic genre popularity and emerging subgenres.
**Phase 4 (social life): built and tested.** Contacts, friendships, dating, engagement, weddings, kids, breakups/divorce; Clout social app; nightclubs, VIP, bars, strip club, house and celebrity parties; restaurants; buying/renting homes with mortgages and furniture; businesses with managers and weekly P&L; hotels and flights between cities; NPC couples and families.
**Phase 5 (entertainment): built and tested.** Shows from open mics to stadiums, tours, the rhythm game (A/B/X/Y, D/F/J/K, touch; easy mode and difficulty settings), rehearsal, sim shows, music videos, rap battles, yearly awards, certifications for NPCs too, the agenda and sim-to-next-event.
Balance: fans mostly re-listen; new fans come from outreach, playlists and viral spikes, so growth no longer compounds. Good songs (~70 quality, 2 a month) follow the owner's progression guide.
**Wedding/kids upgrade: built and tested.** Weddings are planned for a date with a venue and guest list and happen as a calendar event; babies are due on an exact day, born on it, and you name them.
**Phase 6 (lifestyle and crime): built and tested.** Dealerships (starter, used, sports, luxury, SUV, truck, supercar), drivable cars with fuel, damage, repairs, mods, garage space and storage; gun store (21+, no felony), street guns, six weapons, body armor, health bar, regen, downed state, hospital, permanent but very hard death; shootouts (rare, hood at night), muggings, robberies, corner work, two gangs; police posts and chases with visible sight circles (ground and minimap); witnesses and snitch odds (hood 0.5%/15% murder, elsewhere 7%/83%); evidence, warrants, arrests, court with lawyers and pleas, playable prison (time runs 8x, early release for good behavior); seven fictional drugs with tolerance, addiction, withdrawal, overdoses, rehab and career effects; jewelry with drip that attracts muggers; real-based artists can be killed in the open world (huge heat).
**Extras: built and tested.** Established Rapper Mode (unlocked when any save reaches the top 5 rappers; start as Well-Known, Famous, Great or All-Timer with a matching past), rapper-producers (3 per city plus Jontay Best, Tractor Scoot, K. Cole), voice and delivery choice in the creator.
Graphics: on hold; the owner may supply an asset kit.
Waiting on the owner: the producer list.

## Open questions for the owner
- (answered) All-Timers is its own tier, between Great and GOAT.
