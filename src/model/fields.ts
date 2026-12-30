export interface Point { x: number; y: number }
const points = (s:number[][]):Point[] => s.map(([x,y])=>({x,y}));
const original = [[1,1.25],[3,1.22],[5,1.25],[7.15,1.3],[2,5.75],[5,5.75],[8,5.85],[3,4]];

// Positions are in ten by six garden units. Keep the old site numbers and
// waypoint indices on the first three fields for existing checkpoints.
export const FIELDS = [
  {
    name:'Coral Path', tag:'Sunrise', turf:['#b7d257','#699e37','#35682a'], path:['#f5d185','#c9934f','#8c562f'],
    trail:points([[0,4],[2,4],[2,2],[6,2],[6,5],[9,5]]),
    plots:points(original),
    story:'The beetles found a way through the fence! Pip has eight tree stumps, a bag of acorns and until sundown to save the tomatoes.',
    tip:'Place an Acorn Sling on plot 8 at the bend. It can cover the road twice.',
    rule:'A long bend gives you time to learn the ropes.',
    epilogue:'The first tomatoes are safe. A leaf boat has arrived from the meadow, carrying a note full of tiny tooth marks.',
  },
  {
    name:'Meadow Path', tag:'High summer', turf:['#c7de65','#6da941','#37695a'],path:['#ffe3ac','#cd985d','#8d5a3b'],
    trail:points([[0,2],[3,2],[3,5],[7,5],[7,3],[9,3]]),
    plots:points([[1.2,1.1],[3.9,1.18],[5.35,2.7],[7,1.62],[2,5.65],[5,5.94],[8.02,5.32],[2.05,3.45]]),
    story:'Buttercups as tall as trees! The moths can see all the way to our greenhouse from up there.',
    tip:'Chill the fast fliers with Frostbells and finish them with a Sling.',
    rule:'Tailwind gives moths 18% more speed.',
    epilogue:'The moths settle into the buttercups. Someone lights a lantern by the Moon Gate.',
  },
  {
    name:'Moon Gate', tag:'Twilight',turf:['#6eb599','#387d7b','#203e61'],path:['#ccb6a2','#978480','#554864'],
    trail:points([[0,5],[4,5],[4,2],[8,2],[8,4],[9,4]]),
    plots:points([[1.4,3.35],[2.9,1.42],[5,1.2],[7.1,1.14],[1.9,5.9],[5.12,5.25],[7.56,5.42],[3.04,3.64]]),
    story:'Blue lanterns flicker above the gate. A column of iron horns is coming for the night-blooming strawberries.',
    tip:'Spark Coils ignore armor and arc between pests. Use the center bend.',
    rule:'Starlight hardens beetle shells by 2 armor.',
    epilogue:'Pip rolls the last shell back through the gate. In its shine, the ember light of a pumpkin field.',
  },
  {
    name:'Pumpkin Run', tag:'Harvest',turf:['#dfbd4e','#a68733','#6e4528'],path:['#ffdb8d','#cd8551','#8a452c'],
    trail:points([[0,2],[1.9,2],[1.9,5],[4.5,5],[4.5,2],[7.3,2],[7.3,4.6],[9.1,4.6]]),
    plots:points([[1,1.15],[3.12,2.52],[5.45,1.15],[7.87,1.22],[1,5.42],[3.15,5.9],[6.42,4.6],[5.43,3.62]]),
    story:'There is a hullabaloo behind the wheelbarrow. Caterpillars have been stowing away in the pumpkins.',
    tip:'Mortars catch a whole crowd. Aim at the back of the line to hit new arrivals.',
    rule:'Every brood hatches an extra ladybird.',
    epilogue:'The last pumpkin thumps into the cart. Downhill, frost spreads across the cabbage patch.',
  },
  {
    name:'Silver Hollow', tag:'First frost',turf:['#bbdada','#729da3','#425782'],path:['#ebe5dd','#b3acaf','#6e758a'],
    trail:points([[0,5.35],[1.8,5.35],[1.8,1.67],[5.5,1.67],[5.5,5.22],[8.24,5.22],[8.24,2],[9.22,2]]),
    plots:points([[.9,2.92],[3.17,2.55],[4.62,3.38],[7.38,1.45],[2.86,5.16],[4.48,5.83],[9.1,4.58],[6.9,4.26]]),
    story:'The frost makes the snail trails shine like silver. The pests are sliding downhill faster than they can walk.',
    tip:'Use the extra turns. Save a full charge for the wave of skaters.',
    rule:'Icy ground gives every pest 14% more speed.',
    epilogue:'The dawn thaws the last patch of snow. A tiny violet crown glints at the top of the hill.',
  },
  {
    name:'Crown Hill',tag:'Last stand',turf:['#afab70','#617f56','#37385d'],path:['#efd098','#c28967','#7b4750'],
    trail:points([[0,3.45],[2.4,3.45],[2.4,1.6],[5,1.6],[5,5.32],[7.48,5.32],[7.48,3.05],[9.14,3.05]]),
    plots:points([[1.18,1.88],[3.52,2.62],[5.95,1.42],[8.13,1.65],[2,4.84],[3.96,5.41],[8.54,5.4],[6.37,3.97]]),
    story:'One greenhouse left. Her Majesty has called every bug in the valley to the hill. That ought to be quite a picnic.',
    tip:'Combine frost and lightning. Give your long-range Slings the Strongest order.',
    rule:'The queen sends an extra escort on every wave.',
    epilogue:'The queen takes off her crown and apologizes for the ruckus. All she wanted was a strawberry. The whole valley shares a pie.',
  },
];
export const pathForMap = (id:number) => FIELDS[id].trail;
export const sitesForMap = (id:number) => FIELDS[id].plots;
export const TITLES = ['Soft start','On the wing','Iron horns','The hatchery','Royal visit','Snail mail','Cloudburst','The stampede','Dusk patrol','Long live the queen'];
export const DIFFICULTIES = ['Picnic','Garden','Bramble'] as const;
