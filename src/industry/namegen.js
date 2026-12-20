// Artist names for the whole 12.56M population. Owner's rules:
//  - Every generated artist keeps the SAME name in every save (names come from the fixed world layout).
//  - Their tier/starting position is reshuffled per save (population.js).
//  - Names that sound like a genre stay locked to that genre in every save (e.g. "Deacon ..." is always
//    Christian Rap, "Screwtape ..." always Slab Rap, a "... Choir" always Gospel, "DJ ..." Electronic).
//  - Neutral names get a different genre each save.
// Names are unique by construction: each name space is a mixed-radix product of word lists, and every
// artist index maps to a distinct cell of exactly one space.
import { coprimeMul, scrambleFast } from './hash.js';

const W = (s) => [...new Set(s.trim().split(/\s*\|\s*/))];

// ---------- rapper word lists (all lists are kept disjoint where templates could collide) ----------
const R_PREFIX = W(`Lil | Big | Young | Yung | MC | King | Baby | Rich | OG | Tiny | Slim | Kid | Sir | Duke | Lord | Lucky | Silky | Mister | Shawty | Pretty | Sleepy | Frosty | Drippy | Wavy | Smokey | Bandit | Rowdy | Static | Turbo | Mega | Saucy | Choppa | Stacks | Glo | Fly | Boss | Prince | Uncle | Cousin | Chief | Major | Captain | Doc | Coach | Real | Loyal | Hot | Ice | Lazy | Quiet | Loud | Smooth | Tricky | Swervy | Flossy | Hazy | Breezy | Shady | Gritty`);
const R_WORD = W(`Mario | Jeff | Tony | Rico | Nico | Dre | Tay | Jay | Kev | Moe | Ray | Lou | Benny | Danny | Eddie | Frankie | Gino | Hank | Izzy | Jojo | Kenny | Lenny | Manny | Nate | Ozzy | Pauly | Reggie | Sammy | Teddy | Vinny | Wally | Zeke | Bobby | Cash | Dime | Nickel | Penny | Ruby | Jade | Onyx | Cobra | Python | Gator | Falcon | Hawk | Raven | Wolf | Panther | Tiger | Lion | Fox | Bear | Shark | Mantis | Scorpion | Viper | Dragon | Phoenix | Rhino | Moose | Bison | Coyote | Jackal | Hyena | Badger | Otter | Beaver | Ferret | Weasel | Mongoose | Lynx | Puma | Jaguar | Ocelot | Cheetah | Gazelle | Mustang | Bronco | Stallion | Pony | Donkey | Goat Milk | Buffalo | Pelican | Flamingo | Parrot | Toucan | Pigeon | Crow | Magpie | Sparrow | Robin | Finch | Owl | Eagle | Condor | Vulture | Kite | Comet | Meteor | Nova | Orbit | Rocket | Saturn | Pluto | Mercury | Jupiter | Neptune | Cosmo | Galaxy | Lunar | Solar | Eclipse | Thunder | Lightning | Storm | Blizzard | Tornado | Cyclone | Tsunami | Volcano | Avalanche | Quake | Flame | Blaze | Ember | Ash | Smoke | Fog | Mist | Frost | Glacier | Ice Cube Tray | Snow | Hail | Sleet | Rain | Drizzle | Monsoon | Desert | Canyon | Mesa | Ridge | Summit | Valley | River | Creek | Bayou | Delta | Harbor | Pier | Dock | Anchor | Compass | Atlas | Ledger | Receipt | Invoice | Check | Wire | Deposit | Vault | Safe | Bank | Loot | Bag | Bread | Dough | Cheddar | Guap | Bands | Racks | Paper | Change | Coin | Token | Chip | Dice | Domino | Ace | Joker | Deuce | Trey | Jack | Queen | Spade | Club | Diamond | Heart | Crown | Throne | Castle | Tower | Bridge | Tunnel | Alley | Block | Corner | Avenue | Boulevard | Highway | Freeway | Exit | Ramp | Lane | Route | Mile | Turnpike | Station | Terminal | Airport | Runway | Jet | Plane | Chopper Pilot | Yacht | Boat | Canoe | Kayak | Raft | Sub | Tank | Truck | Van | Bus | Taxi | Cab | Limo | Coupe | Sedan | Wagon | Hatch | Bike | Scooter | Skate | Board | Wheel | Rim | Tire | Engine | Motor | Piston | Gear | Clutch | Brake | Throttle | Nitro | Gas | Diesel | Battery | Volt | Amp | Watt | Ohm | Circuit | Wire Tap | Signal | Radio | Static Line | Channel | Remote | Pager | Beeper | Flip Phone | Laptop | Tablet | Pixel | Byte | Glitch | Virus | Malware | Firewall | Server | Cloud | Data | Code | Script | Cipher | Puzzle | Riddle | Mystery | Secret | Rumor | Whisper | Echo | Shadow | Ghost Town | Phantom | Spirit | Omen | Karma | Fate | Destiny | Legacy | Empire | Dynasty | Kingdom | Nation | Tribe | Clan | Squad | Gang Green | Crew | Team | Unit | Fleet | Army | Legion | Battalion | Platoon | Rookie | Vet | Pro | Champ | Legend | Hero | Villain | Rebel | Outlaw | Ranger | Sheriff | Deputy | Marshal | Bounty | Hunter | Trapper | Fisher | Farmer | Rancher | Cowboy | Gambler | Hustler | Dealer | Broker | Banker | Tycoon | Mogul | Baron | Magnate | Heir | Mint | Sage | Basil | Pepper | Cinnamon | Nutmeg | Ginger | Honey | Syrup | Butter | Biscuit | Waffle | Pancake | Muffin | Cupcake | Brownie | Cookie | Cereal | Noodle | Dumpling | Taco | Burrito | Nacho | Pretzel | Pickle | Olive | Mango | Papaya | Guava | Kiwi | Melon | Peach | Plum | Cherry | Berry | Lemon | Lime | Grape | Apple | Banana | Coconut | Almond | Cashew | Peanut | Walnut | Pecan | Pistachio | Sushi | Ramen | Gumbo | Jambalaya | Brisket | Rib Tip | Wing | Tender | Nugget | Slider | Burger | Hotdog | Gyro | Falafel | Kebab | Curry`);
const R_SUFFIX = W(`Da Kid | Tha Great | Money | Gotti | Mane | Bandz | Jr. | Tha Don | 2x | Montana | Capone | Blanco | Tha Truth | Da Prince | Tha Plug | Bankroll | Da Boss | Tha General | 4Real | Tha Rapper | Racks | Millions | Forever | Tha Legend | Da Menace | Tha Problem | Tha Prophet | Tha Wizard | Da Goon | 100 | Tha Chef | Tha Mayor | Da Saint | Tha Kid | XL | Tha Third | Supreme | Deluxe | Exclusive | Unlimited`);
const R_INIT = W(`A | B | C | D | E | F | G | H | J | K | L | M | N | P | Q | R | S | T | V | W | Y | Z`);
const R_SURNAME_RAW = W(`Brunson | Cheesy | Mackey | Dupree | Holloway | Banks | Payne | Pruitt | Gaines | Hollis | Rucker | Spears | Battle | Whitlock | Mabry | Fobbs | Ledbetter | Rawls | Sapp | Tubbs | Wingo | Yarbrough | Zollicoffer | Bledsoe | Crumpler | Dorsey | Easley | Funderburk | Goolsby | Hairston | Isom | Jeter | Kimbrough | Lockhart | Moultrie | Nesbitt | Overstreet | Peebles | Quarles | Ravenell | Stallworth | Tolliver | Upshaw | Vance | Waddell | Akins | Boykin | Cotton | Dandridge | Epps | Fair | Gholston | Hargrove | Ingram | Jernigan | Kearse | Lassiter | Mims | Nunnally | Orr | Pettaway | Ruffin | Scruggs | Tisdale | Varner | Wiggins | Abernathy | Bivens | Chisholm | Dawkins | Elam | Foy | Grier | Haynes | Irby | Joiner | Kilgore | Lumpkin | McCray | Newsome | Odom | Pickens | Rountree | Sledge | Tarver | Utley | Venable | Womack | Askew | Bynum | Cureton | Draper | Exum | Fuqua | Gamble | Hightower | Ivory | Jessup | Knox | Lyles | Mayweather | Nix | Oglesby | Pigford | Redd | Satterwhite | Tibbs | Vick | Wimberly | Alston | Bellamy | Coley | Dukes | Everette | Felder | Goins | Hurd | Isaac | Jiles | Kirkland | Lowery | Massey | Noble | Outlaw | Purifoy | Rollins | Sims | Tate | Vaughn | Whitfield | Amos | Biggs | Crowder | Dillard | Ellerbe | Faison | Grant | Hester | Jefferies | Kendrick | Leak | Merritt | Norwood | Oates | Pope | Rhodes | Strickland | Toney | Vinson | Wooten`);
const R_ADJ = W(`Icy | Cool | Cozy | Spicy | Crispy | Saucy Boy | Chill | Shiny | Sticky | Fuzzy | Grimey | Swaggy | Jiggy | Classy | Bossy | Lucky Boy | Clutch | Funky | Groovy | Peachy | Salty | Sweet | Sour | Zesty | Tangy | Toasty | Crunchy | Chunky | Bouncy | Jumpy | Sneaky | Flashy | Dapper | Fancy | Swanky | Snazzy | Plush | Velvet | Golden | Silver | Platinum | Copper | Bronze | Chrome | Neon | Electric | Magnetic | Cosmic | Atomic | Sonic | Hyper | Super | Ultra | Mighty | Royal | Noble | Humble | Hungry | Thirsty | Restless | Fearless | Reckless | Ruthless | Heartless | Nameless | Lawless | Careless | Faithful | Grateful | Stylish | Polished | Smooth Talk | Rugged | Rough | Raw | Real Talk | Solid | Steady | Rapid | Swift | Quick | Nimble | Sharp | Slick | Slippery | Steamy | Smoky | Misty | Foggy | Rainy | Sunny | Windy | Stormy | Snowy | Frozen | Melted | Burnt | Charred | Sizzlin | Blazin | Rollin | Ridin | Slidin | Glidin | Driftin | Floatin | Shinin | Grindin | Stuntin | Flexin | Steppin | Trappin | Rappin | Clappin | Snappin`);
const R_FIRST = W(`Jeff | Mario | Gary | Larry | Terry | Barry | Jerry | Kevin | Calvin | Melvin | Marvin | Alvin | Darnell | Cornell | Lionel | Leroy | Elroy | Delroy | Fitz | Otis | Clyde | Floyd | Lloyd | Boyd | Earl | Merle | Carl | Darryl | Cyril | Virgil | Cecil | Lucius | Rufus | Doug | Greg | Craig | Todd | Rodney | Dwight | Clint | Curtis | Kurt | Brent | Trent | Vince | Lance | Chance | Duane | Shane | Wayne | Gene | Dean | Sean | Shawn | Ron | Don | Lonnie | Ronnie | Donnie | Johnny | Jimmy | Timmy | Tommy | Rocky | Ricky | Nicky | Mikey | Ike | Spike | Mike | Steve | Dave | Chad | Brad | Thad | Vlad | Ahmad | Rashad | Jarrod | Gerald | Harold | Howard | Leonard | Bernard | Richard | Edward | Stanley | Wesley | Ashley | Bradley | Marley | Harley | Stanford | Clifford | Radford | Bryce | Royce | Boyce | Joyce | Brenda | Wanda | Rhonda | Linda | Glenda | Tonya | Sonya | Latoya | Keisha | Tasha | Trina | Gina | Tina | Nina | Dina | Ruth | Edna | Myrtle | Gladys | Mabel | Hazel | Ethel | Mildred | Bertha Lou | Agnes | Doris | Norma | Gloria | Wilma | Thelma | Velma | Selma | Alma | Irma | Erma | Dolores | Lorraine | Charlene | Darlene | Marlene | Arlene | Pauline | Maxine | Earlene`);
const CV_RE = /^(?:(?:br|dr|kr|tr|st|sh|ch|th|bl|fl|gl|kl|pl|sl|gr|[bcdfghjklmnprstvzxwy])(?:ai|ea|ia|io|ae|ei|ou|[aeiou]))+$/;
const R_SURNAME = R_SURNAME_RAW.filter((x) => !R_WORD.includes(x) && !R_FIRST.includes(x) && !CV_RE.test(x.toLowerCase()));
// Genre-locked rapper name parts.
const R_LOCK = {
  christian: { pre: W(`Deacon | Brother | Pastor | Saint | Minister | Bishop | Elder | Psalm | Gospel Boy | Shepherd | Preacher | Reverend | Disciple | Apostle | Choir Boy`), sufAllowed: false },
  slab: { pre: W(`Screwtape | Candy Paint | Swangin | Third Coast | Purple | Slab | Syrup Sippin | Pokin | Chopped | Slowed | Fifth Wheel | Trunk Pop | Cadillac | Elbow | Southside Slow`), sufAllowed: true },
  drill: { pre: W(`Opp Block | Bando | Kay | Shotta | Smoke Grey | Sliding | Ski Mask | No Love | Grave Yard | Tunnel Vision | Hood Ghost | Corner Boy | Cold Steel | Blacked Out | Hollow`), sufAllowed: true },
  meme: { pre: W(`Stinky | Goofy | Crusty | Soggy | Moist | Chunky Monkey | Silly | Dorky | Wiggly | Squishy | Goober | Lumpy | Sweaty | Funky Socks | Mid`), sufAllowed: true },
  emo: { pre: W(`Sad | Lonely | Broken | Midnight | Teardrop | Heartache | Faded | Numb | Hollow Heart | Grey Sky | Cold Hearted | Lost Boy | Pale | Bleeding | Sleepless`), sufAllowed: false },
  twerk: { pre: W(`Thick | Shake It | Bounce | Juicy Peach | Twerk Queen | Booty Bandit | Jiggle | Hot Girl | Clap Back | Throw It | Shimmy | Wobble | Pop Lock | Drop It | Sassy`), sufAllowed: false },
};
const LOCK_KEYS = Object.keys(R_LOCK);

// ---------- non-rap lists ----------
const FIRST = W(`Maya | Ava | Ella | Lily | Chloe | Zoe | Nora | Leah | Mila | Aria | Luna | Ivy | Ruby | Hazel | Violet | Stella | Aurora | Willow | Hannah | Grace | Sophie | Emma | Olivia | Amelia | Isla | Freya | Esme | Clara | Iris | Rose | Daisy | Poppy | Margot | Celeste | Juno | Thea | Maeve | Sienna | Talia | Kira | Naomi | Sadie | Paige | Harper | Quinn | Riley | Avery | Morgan | Jordan | Taylor | Casey | Skyler | Rowan | Reese | Emery | Blair | Sloane | Tessa | Jenna | Kayla | Brianna | Gabriela | Lucia | Valeria | Camila | Daniela | Mariana | Paula | Elena | Ines | Carmen | Pilar | Rocio | Soledad | Yara | Amara | Zainab | Fatima | Aisha | Imani | Nia | Zuri | Ama | Adaeze | Chioma | Kemi | Ife | Sade | Thandi | Lerato | Ayana | Keiko | Yuki | Hana | Mei | Lin | Jia | Sora | Mina | Seo-yeon | Ji-woo | Priya | Ananya | Isha | Diya | Saanvi | Leila | Yasmin | Noor | Dalia | Rania | Ingrid | Astrid | Sigrid | Elin | Saga | Anouk | Fleur | Lotte | Mirela | Ana | Katya | Daria | Alina | Milena | Zofia | Liam | Noah | Oliver | Elijah | James | Lucas | Henry | Theo | Jack | Leo | Owen | Finn | Miles | Felix | Jasper | Silas | Ezra | Jude | Rhys | Callum | Declan | Rory | Arlo | Hugo | Otto | Emil | Axel | Nils | Lars | Soren | Matteo | Luca | Marco | Dario | Enzo | Rafael | Diego | Mateo | Santi | Javier | Pablo | Andres | Tomas | Joaquin | Kofi | Kwame | Chidi | Tunde | Femi | Jabari | Malik | Amir | Omar | Karim | Tariq | Yusuf | Idris | Kenji | Hiro | Ren | Kaito | Min-jun | Ji-ho | Arjun | Rohan | Vikram | Dev | Nikhil | Mateus | Joao | Thiago | Bruno | Caio | Andrei | Mikhail | Pavel | Viktor | Anton | Wyatt | Colt | Beau | Cody | Dallas | Travis | Garrett | Luke | Cole | Brooks | Tucker | Hayes | Jesse | Wade | Clay | Jolene | Loretta | Tammy | Dolly | Reba | Shania | Patsy | June | Emmylou | Lainey | Kacey | Maren | Carly | Bonnie | Lacey`);
const SUR_A = W(`Ash | Black | Bright | Brook | Cald | Clear | Cold | Craw | Dun | East | Ell | Fair | Fern | Fox | Glen | Gold | Gray | Green | Hart | Hay | High | Hol | Kings | Lang | Lock | Long | Mar | Mid | Mill | Mont | Moor | New | North | Oak | Pen | Ravens | Red | Rock | Ros | Rush | Sand | Shel | Silver | Stan | Stone | Sum | Thorn | Wake | West | White | Wild | Wins | Wood | Wy | Ald | Bar | Bel | Ber | Bram | Brad | Carl | Chal | Corn | Dal | Dar | Elling | Fal | Hamp | Har | Hen | Ken | Lin | Mal | Pem | Ruther | Sel | Sher | Stam | Trel | Wal | Wen | Whit | Wil | Ar | Ever | Fen | Gar | Hal | Lan | Nor | Pres | Quen | Rad | Sal | Tal | Ver`);
const SUR_B = W(`ford | wood | well | ton | ley | by | field | worth | brook | dale | stone | more | wick | mont | land | burn | shaw | ridge | hurst | combe | bury | ham | ston | ington | ard | er | ett | an | en | in | son | man | lock | bridge | cott | den | fell | gate | haven | holm | mere | ore | ray | rick | ville`);
// Stage-name syllables are always consonant cluster + vowel cluster, so every made-up name splits
// into syllables exactly one way: no two syllable combinations can spell the same name.
const ONSETS = W(`b | c | d | f | g | h | j | k | l | m | n | p | r | s | t | v | z | br | dr | kr | tr | st | sh | ch | th | bl | fl | gl | kl | pl | sl | x | w | y | gr`);
const NUCLEI = W(`a | e | i | o | u | ai | ea | ia | io | ae | ei | ou`);
const MONO_SYL = ONSETS.flatMap((o) => NUCLEI.map((n) => o + n));
const BAND_ADJ = W(`Black | Silver | Velvet | Electric | Broken | Hollow | Burning | Frozen | Wild | Lonely | Golden | Crimson | Midnight | Neon | Paper | Glass | Iron | Rusty | Wooden | Violet | Scarlet | Pale | Bright | Dark | Quiet | Loud | Restless | Wandering | Falling | Rising | Sleeping | Dreaming | Howling | Burnt | Faded | Crooked | Hidden | Secret | Lost | Last | First | Little | Great | Modern | Ancient | Holy | Savage | Gentle | Tender | Bitter | Sweet | Sour | Static | Analog | Digital | Cosmic | Lunar | Solar | Arctic | Tropical | Desert | Coastal | Northern | Southern | Western | Eastern | Atomic | Plastic | Chrome | Copper | Rubber | Cotton | Leather | Satin | Marble | Concrete | Electric Blue | Ghostly | Haunted | Rabid | Feral | Royal | Common | Strange | Curious | Bored | Tired | Happy | Sad | Angry | Nervous | Brave | Clever | Lazy | Noisy`);
const BAND_NOUN = W(`Wolves | Ravens | Crows | Foxes | Tigers | Lions | Bears | Sharks | Snakes | Hounds | Horses | Rabbits | Owls | Hawks | Doves | Sparrows | Moths | Bees | Wasps | Hornets | Spiders | Beetles | Ghosts | Spirits | Saints | Sinners | Angels | Demons | Kings | Queens | Princes | Knights | Pilots | Sailors | Pirates | Drifters | Strangers | Lovers | Thieves | Liars | Prophets | Poets | Painters | Dreamers | Rebels | Outlaws | Rangers | Wanderers | Astronauts | Robots | Machines | Engines | Satellites | Comets | Planets | Stars | Moons | Suns | Skies | Clouds | Storms | Waves | Tides | Rivers | Mountains | Valleys | Canyons | Deserts | Forests | Pines | Roses | Lilies | Thorns | Bones | Hearts | Eyes | Hands | Teeth | Shadows | Mirrors | Windows | Doors | Keys | Locks | Bells | Drums | Wires | Signals | Radios | Echoes | Voices | Whispers | Secrets | Daydreams | Nightmares | Fevers | Embers | Flames | Sparks | Lights | Lanterns | Candles | Arrows | Swords | Shields | Crowns | Diamonds | Pearls | Coins | Cards | Dice | Chains`);
const BAND_SING = W(`Revival | Theory | Collective | Society | Club | Union | Parade | Circus | Machine | Engine | Signal | Frequency | Motel | Hotel | Garden | Cathedral | Avenue | Highway | Railroad | Harbor | Lighthouse | Observatory | Laboratory | Factory | Academy | Experiment | Project | Situation | Committee | Assembly | Brigade | Orchestra | Cartel | Syndicate | Agency | Department | Institute | Foundation | District | Republic`);
const NUMBERS = W(`Two | Three | Four | Five | Six | Seven | Eight | Nine | Ten | Eleven | Twelve | Thirteen | Twenty | Forty | Hundred | Thousand | Million | Zero | Double | Triple`);
const DJ_PRE = W(`DJ | MC Synth | Producer | Selector | Sound of`);
const GOSPEL_GROUP = W(`Choir | Mass Choir | Singers | Gospel Singers | Praise Team | Ensemble | Chorale | Worship | Voices of Praise | Revival Choir | Jubilee Singers | Harmony`);
const COUNTRY_MID = W(`Ray | Lynn | Mae | Jo | Lee | Ann | Beth | Sue | Dean | Wayne | Earl | June | Belle | Grace | Rose`);

// ---------- name spaces ----------
// Each space: size, a builder from an index within the space, and how it picks a genre.
//   lock: a fixed genre for every name in the space (genre-flavored), or null = neutral (per-save genre).
const SPACES = [];
function space(id, kind, dims, build, lock) { const size = dims.reduce((a, b) => a * b, 1); SPACES.push({ id, kind, dims, size, build, lock }); }
const digits = (i, dims) => { const out = []; for (const d of dims) { out.push(i % d); i = Math.floor(i / d); } return out; };

// Rappers
const R_WORD_P = R_WORD.filter((x) => !BAND_SING.includes(x) && !BAND_NOUN.includes(x));   // never the same as a band name
space('r_prefix', 'rap', [R_PREFIX.length, R_WORD_P.length], ([a, b]) => `${R_PREFIX[a]} ${R_WORD_P[b]}`, null);
space('r_suffix', 'rap', [R_WORD.length, R_SUFFIX.length], ([a, b]) => `${R_WORD[a]} ${R_SUFFIX[b]}`, null);
const R_INIT2 = R_INIT.filter((x) => x !== 'C');   // no 'MC' (that's a prefix)
space('r_init', 'rap', [R_INIT.length, R_INIT2.length, R_SURNAME.length], ([a, b, c]) => `${R_INIT[a]}${R_INIT2[b]} ${R_SURNAME[c]}`, null);
space('r_full', 'rap', [R_FIRST.length, R_SURNAME.length], ([a, b]) => `${R_FIRST[a]} ${R_SURNAME[b]}`, null);
space('r_pre_sur', 'rap', [R_PREFIX.length, R_SURNAME.length], ([a, b]) => `${R_PREFIX[a]} ${R_SURNAME[b]}`, null);
space('r_adj', 'rap', [R_ADJ.length, R_FIRST.length], ([a, b]) => `${R_ADJ[a]} ${R_FIRST[b]}`, null);
const LOCK_TAIL = [...new Set([...R_FIRST, ...R_WORD])].filter((x) => !BAND_SING.includes(x) && !BAND_NOUN.includes(x));
for (const g of LOCK_KEYS) space('r_' + g, 'rap', [R_LOCK[g].pre.length, LOCK_TAIL.length], ([a, b]) => `${R_LOCK[g].pre[a]} ${LOCK_TAIL[b]}`, g);
// Non-rap
// Compound surnames, deduplicated ("Ell"+"ington" and "Elling"+"ton" are one name), and kept apart from
// the rapper surname list so a singer and a rapper can never share a full name.
const SURS = [...new Set(SUR_B.flatMap((b) => SUR_A.map((a) => a + b)))].filter((x) => !R_SURNAME_RAW.includes(x) && !BAND_SING.includes(x) && !BAND_NOUN.includes(x));
const SUR_N = SURS.length;
const surname = (i) => SURS[i];
space('n_person', 'solo', [FIRST.length, SUR_N], ([a, b]) => `${FIRST[a]} ${surname(b)}`, null);
space('n_person_mid', 'solo', [FIRST.length, 26, SUR_N], ([a, b, c]) => `${FIRST[a]} ${String.fromCharCode(65 + b)}. ${surname(c)}`, null);
space('n_country', 'solo', [FIRST.length, COUNTRY_MID.length, SUR_N], ([a, b, c]) => `${FIRST[a]} ${COUNTRY_MID[b]} ${surname(c)}`, 'country');
space('n_mono2', 'solo', [MONO_SYL.length, MONO_SYL.length], ([a, b]) => cap(MONO_SYL[a] + MONO_SYL[b]), null);
space('n_mono3', 'solo', [MONO_SYL.length, MONO_SYL.length, MONO_SYL.length], ([a, b, c]) => cap(MONO_SYL[a] + MONO_SYL[b] + MONO_SYL[c]), null);
space('n_dj', 'solo', [DJ_PRE.length, MONO_SYL.length, MONO_SYL.length], ([a, b, c]) => `${DJ_PRE[a]} ${cap(MONO_SYL[b] + MONO_SYL[c])}`, 'electronic');
space('n_band_the', 'group', [BAND_ADJ.length, BAND_NOUN.length], ([a, b]) => `The ${BAND_ADJ[a]} ${BAND_NOUN[b]}`, 'rock');
space('n_band_adj', 'group', [BAND_ADJ.length, BAND_SING.length], ([a, b]) => `${BAND_ADJ[a]} ${BAND_SING[b]}`, null);
space('n_band_of', 'group', [BAND_NOUN.length, BAND_NOUN.length], ([a, b]) => `${BAND_NOUN[a]} of ${BAND_NOUN[b]}`, 'rock');
space('n_band_num', 'group', [NUMBERS.length, BAND_NOUN.length], ([a, b]) => `${NUMBERS[a]} ${BAND_NOUN[b]}`, null);
space('n_band_sur', 'group', [SUR_N, BAND_SING.length], ([a, b]) => `The ${surname(a)} ${BAND_SING[b]}`, null);
space('n_gospel', 'group', [SUR_N, GOSPEL_GROUP.length], ([a, b]) => `${surname(a)} ${GOSPEL_GROUP[b]}`, 'gospel');
space('n_gospel_solo', 'solo', [W('Brother | Sister | Pastor | Minister | Deacon | Evangelist').length, FIRST.length, SUR_N], ([a, b, c]) => `${W('Brother | Sister | Pastor | Minister | Deacon | Evangelist')[a]} ${FIRST[b]} ${surname(c)}`, 'gospel');
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// ---------- layout: how many artists come from each space ----------
// Rappers: 143,012 slots minus the owner's 62 named rappers = generated rappers.
// Non-rap: everything else in the 12.56M world. Counts below are fixed (world layout, same every save).
export const RAP_LOCKED_SHARE = { christian: 0.05, slab: 0.025, drill: 0.05, meme: 0.025, emo: 0.035, twerk: 0.045 };
export function buildLayout(rapCount, nonRapCount) {
  const plan = [];
  let lockedTotal = 0;
  for (const g of LOCK_KEYS) { const n = Math.round(rapCount * RAP_LOCKED_SHARE[g]); plan.push(['r_' + g, n]); lockedTotal += n; }
  const neutral = rapCount - lockedTotal;
  // Neutral rapper names: each template gets a share proportional to how many names it can make.
  const neutralSpaces = ['r_prefix', 'r_suffix', 'r_init', 'r_full', 'r_pre_sur', 'r_adj'];
  const caps = neutralSpaces.map((id) => spaceById(id).size), capTot = caps.reduce((a, b) => a + b, 0);
  if (capTot < neutral) throw new Error(`rapper names: ${capTot} possible, ${neutral} needed`);
  let used = 0; neutralSpaces.forEach((id, i) => { const n = i === neutralSpaces.length - 1 ? neutral - used : Math.round(neutral * caps[i] / capTot); used += n; plan.push([id, n]); });
  // Non-rap: [space, share of the population]; spaces that can't hold their share take what they can,
  // and 'rest' takes the remainder (person names with a middle initial: tens of millions possible).
  const NR = [['n_person', 0.95], ['n_country', 0.1], ['n_mono2', 0.95], ['n_mono3', 0.24], ['n_dj', 0.95], ['n_band_the', 0.95], ['n_band_adj', 0.95], ['n_band_of', 0.95], ['n_band_num', 0.95], ['n_band_sur', 0.95], ['n_gospel', 0.95], ['n_gospel_solo', 0.05]];
  let left = nonRapCount;
  for (const [id, f] of NR) { const sp = spaceById(id); const n = Math.min(Math.floor(sp.size * 0.95), Math.round(f <= 0.3 && sp.size > nonRapCount * f ? nonRapCount * f : sp.size * f)); plan.push([id, n]); left -= n; }
  if (left < 0) throw new Error('non-rap layout overflow');
  plan.push(['n_person_mid', left]);
  const blocks = []; let start = 0;
  for (const [id, n] of plan) {
    const sp = spaceById(id);
    if (n > sp.size) throw new Error(`name space ${id} holds ${sp.size}, needs ${n}`);
    blocks.push({ sp, start, count: n, mul: coprimeMul(sp.size, 2654435761 % sp.size + 7), add: (sp.size * 0.37) | 0 });
    start += n;
  }
  return blocks;
}
export function spaceById(id) { return SPACES.find((s) => s.id === id); }
export const SPACE_LIST = SPACES;

// Name of the k-th artist of a block (k in [0, count)): a distinct cell of the block's space.
export function nameIn(block, k) {
  const sp = block.sp;
  const cell = scrambleFast(k, sp.size, block.mul, block.add);
  return sp.build(digits(cell, sp.dims));
}
