// Starting homes. The district decides where in the city the home sits; rent is charged weekly.
export const HOMES = {
  apartment:   { name: 'Small apartment',               district: 'hood',    cash: 1800, rentWeekly: 140, rooms: 'studio',   studioGear: false, blurb: 'One room above a corner store. Cheapest rent, most cash left over.' },
  hoodhouse:   { name: 'Affordable neighborhood house', district: 'hood',    cash: 1200, rentWeekly: 190, rooms: 'house',    studioGear: false, blurb: 'A worn little house on a busy block. More space, less savings.' },
  suburban:    { name: 'Modest suburban home',          district: 'suburbs', cash: 900,  rentWeekly: 240, rooms: 'house',    studioGear: false, blurb: 'Quiet street, a yard, far from the action downtown.' },
  studioapt:   { name: 'Basic apartment + recording gear', district: 'hood', cash: 600,  rentWeekly: 150, rooms: 'studio',   studioGear: true,  blurb: 'Cramped, but you already own a mic, interface and laptop.' },
};
