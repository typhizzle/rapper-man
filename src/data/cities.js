// One reusable map, many identities. A city theme changes names, signs, colours and the local scene.
// The same seeded layout is used for every city, so districts sit in the same places.
export const CITIES = {
  houston: {
    name: 'Houston', nickname: 'H-Town', scene: 'Southern Rap — slab culture, chopped & screwed',
    palette: { sky: 0x9cc7e6, accent: '#c8102e', sign: '#ffcc33', hood: 0xb8a88a, downtown: 0x8fa3b5, suburbs: 0xd9cbb0, industrial: 0x8a8478, entertainment: 0x8a5fa8, luxury: 0xe8e0d0 },
    districts: { hood: 'Third Ward', downtown: 'Downtown', suburbs: 'Westchase', industrial: 'East End Yards', entertainment: 'Midtown', luxury: 'River Oaks' },
    work: { restaurant: 'Bayou Burger Co.', retail: 'Lone Star Mart', delivery: 'H-Town Express Delivery' },
    studios: { block: 'Purple Lane Studio', pro: 'Screwtape Sound Lab' },
    businesses: ['Screwtape Records', 'Candy Paint Customs', 'Third Coast Grill', 'Swang Shop', 'Purple Lane Studio', 'Bayou Wings', 'Gulf Gold & Grills', 'Slab City Tires', 'Pecan Park Market', 'Southside Barber'],
  },
  atlanta: {
    name: 'Atlanta', nickname: 'The A', scene: 'Trap Rap — studios on every corner',
    palette: { sky: 0xa9cfe0, accent: '#e05a1b', sign: '#ff7a3d', hood: 0xb59c86, downtown: 0x93a6ad, suburbs: 0xd6cdb6, industrial: 0x87857c, entertainment: 0x7f5c9e, luxury: 0xece4d6 },
    districts: { hood: 'Zone 6', downtown: 'Downtown', suburbs: 'Decatur', industrial: 'Westside Yards', entertainment: 'Edgewood', luxury: 'Buckhead' },
    work: { restaurant: 'Peach State Chicken', retail: 'Southside Supercenter', delivery: 'ATL Dash Delivery' },
    studios: { block: 'Zone 6 Booth', pro: 'Peachtree Platinum Studios' },
    businesses: ['Peachtree Trap House Studio', 'Lemon Pepper Spot', 'Zone Six Kicks', 'Magic Hour Lounge', 'Southern Fried Beats', 'Bankhead Barber', 'ATL Ice Co.', 'Ponce Records', 'Old Fourth Grill', 'Westview Market'],
  },
  chicago: {
    name: 'Chicago', nickname: 'Chi-Town', scene: 'Drill Rap — the city that started it, plus soulful lyricists',
    palette: { sky: 0x9fb4c8, accent: '#41b6e6', sign: '#e4002b', hood: 0xa6907e, downtown: 0x8598a8, suburbs: 0xd0c6b2, industrial: 0x807b72, entertainment: 0x6f5fa0, luxury: 0xe6dfd2 },
    districts: { hood: 'South Side', downtown: 'The Loop', suburbs: 'Oak Lawn', industrial: 'Stockyards', entertainment: 'River North', luxury: 'Gold Coast' },
    work: { restaurant: 'Deep Dish Depot', retail: 'Lakeshore Mart', delivery: 'Windy City Couriers' },
    studios: { block: 'Southside Drill Booth', pro: 'Lakefront Sound Studios' },
    businesses: ['O-Block Beats', 'Windy City Wings', 'Lakeshore Kicks', 'Chiraq Records', 'Maxwell Street Polish', 'Gold Coast Jewelers', 'Halsted Barber', 'Juke House Vinyl', 'Italian Beef Stand', 'Southside Market'],
  },
  detroit: {
    name: 'Detroit', nickname: 'The D', scene: 'Lyricist & fast-flow rap, plus a gritty street scene',
    palette: { sky: 0x9aaabb, accent: '#0c2c56', sign: '#ff6b1a', hood: 0x9c8b7c, downtown: 0x8292a0, suburbs: 0xccc3b0, industrial: 0x7b766d, entertainment: 0x6a5c96, luxury: 0xe2dbcf },
    districts: { hood: 'East Side', downtown: 'Downtown D', suburbs: 'Dearborn Heights', industrial: 'Motor Yards', entertainment: 'Greektown', luxury: 'Palmer Woods' },
    work: { restaurant: 'Coney Corner', retail: 'Motor City Mart', delivery: 'Eight Mile Express' },
    studios: { block: 'East Side Booth', pro: 'Motor City Sound' },
    businesses: ['Eight Mile Records', 'Coney Island Diner', 'Motor City Kicks', 'Assembly Line Beats', 'Woodward Barber', 'Rust Belt Gold', 'Gratiot Market', 'Hitsville Vinyl', 'Belle Isle Grill', 'Corktown Ink'],
  },
  newyork: {
    name: 'New York', nickname: 'NYC', scene: 'Old-School, Lyricist & Drill Rap',
    palette: { sky: 0xa7bccc, accent: '#1f4fbf', sign: '#ffd800', hood: 0xa98e7d, downtown: 0x8995a3, suburbs: 0xcfc7b5, industrial: 0x7e7a72, entertainment: 0x6e66a8, luxury: 0xe3ddd2 },
    districts: { hood: 'The Bronx', downtown: 'Midtown', suburbs: 'Staten Side', industrial: 'Navy Yard', entertainment: 'Harlem Lights', luxury: 'Upper East' },
    work: { restaurant: 'Five Boroughs Diner', retail: 'Empire Discount Mart', delivery: 'Metro Rush Delivery' },
    studios: { block: 'Basement Bars Studio', pro: 'Empire Sound Studios' },
    businesses: ['Boogie Down Records', 'Bodega 24/7', 'Five Borough Beats', 'Cypher Pizza', 'Uptown Fits', 'Gold Rope Jewelers', 'Grand Concourse Barber', 'Breakbeat Vinyl', 'Empire Deli', 'Subway Sound Studio'],
  },
  losangeles: {
    name: 'Los Angeles', nickname: 'LA', scene: 'West Coast Melodic & Pop Rap',
    palette: { sky: 0xb7d8ee, accent: '#f2a20c', sign: '#ff5fa2', hood: 0xc7ad8c, downtown: 0x9aacb8, suburbs: 0xe2d4b6, industrial: 0x90897b, entertainment: 0x9a5f9c, luxury: 0xf0e8d8 },
    districts: { hood: 'South Central', downtown: 'Downtown LA', suburbs: 'Inglewood Hills', industrial: 'Arts Yards', entertainment: 'Sunset Strip', luxury: 'Bel Aire Heights' },
    work: { restaurant: 'Sunset Burger Shack', retail: 'Pacific Value Mart', delivery: 'Westside Drop Delivery' },
    studios: { block: 'Westside Garage Studio', pro: 'Sunset Gold Recording' },
    businesses: ['Crenshaw Records', 'Lowrider Customs', 'Taco Tuesday Hut', 'Sunset Sound Lab', 'Palm Tree Kicks', 'Venice Ink', 'Westside Gold', 'Compton Burgers', 'Slauson Market', 'Hyde Park Barber'],
  },
};
export const CITY_IDS = Object.keys(CITIES);
