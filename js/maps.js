// BunnyHeist: the two main museums. Raw level objects in core.js's format (see the notes at the top of its level list);
// core.js appends them to MH.LEVELS as 6 and 7. This file loads before core.js and needs nothing.
// Extra fields, all in TILE coordinates (the middle of a tile is +.5, so van [1.5,22.5,a] sits at world 2, 23):
//   theme, main, tall: wall height. glass: rectangles of 'G' (solid, see-through).
//   van / truck: [x,z,heading of the front], the middle of their 'V' / 'T' tiles. X = the tile behind the van's open doors.
//   eat: tiles for eating by the truck. wc: cubicles {x,z,dx,dz,w,d}, (x+.5,z+.5) is the middle and may lie
//   between tiles, (dx,dz) points out of the door, w is the inner width across the door, d the inner depth. cctv: ceiling cameras {x,z,a,n}.
//   desk: the chair in the security room {x,z,a,n,room}, seat in the middle of its tile, a = where the seated guard looks. The 'G' tiles in front are the desk,
//   the one in the wall is a window. Both rooms have two doors, so nobody is trapped in them.
//   jail: the cell {x,z,w,d,dx,dz,n,room}, written like a cubicle; (dx,dz) points out of the cell door. The front row of its tiles is 'G': bars and door,
//   always solid, so nobody walks in or out by himself. Prisoners are put inside, and put down in front of the door again when they get out.
//   power: the switchboard {x,z,a,n,room}, written like the desk: stand in the middle of the tile and look along a.
//   low: 'G' tiles [x,z,height] that can be jumped over, one tile thick. Edges between two floors can always be jumped.
//   chute: the two garbage hatches {x,z,dx,dz,n}: the floor tile in front, (dx,dz) from the wall into the room, n = the room.
//   bin: the dumpster they both end in {x,z,dx,dz}: the middle of its two 'G' tiles, (dx,dz) from the wall into the street.
//   master: paintings [x,z] that need a photo and a sketch. pics: 'x z' -> picture seed. party.c: the broom cupboard.
//   roof: [x0,z0,x1,z1,kind,height], looks: [x0,z0,x1,z1,style], props: things for world.js to draw.
window.MH=window.MH||{};
(function(){
const V=(c,x0,z0,x1,z1)=>{const o=[];for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)o.push(c+' '+x+' '+z);return o.join(',')};
window.MH.MAPS=[
// Floor 0 everywhere but the long gallery and loft (north) and the terrace (south), which are one flight up. The street is along the south-west.
{n:'The Grand Museum',d:'Every wing is open, and so is every eye.',par:420,prize:'The Midnight Carrot',
 tip:'Every wing has two ways out. Learn them before you need them.',
 theme:'grand',main:1,tall:5.4,w:45,h:41,a:-Math.PI/2,
 room:[[1,1,42,32],[42,1,43,8],[1,34,20,39],[22,34,29,39],[32,35,42,39]],
 wall:[[1,7,2,7],[5,7,12,7],[26,7,29,7],[32,7,33,7],            // south side of the long gallery, open over the court
  [12,1,12,1],[12,6,12,6],[26,1,26,1],[26,6,26,6],               // arches along it
  [10,7,10,13],[10,16,10,17],[10,19,10,25],[10,28,10,32],                      // foyer and cloakroom | court and porcelain hall
  [1,21,3,21],[6,21,14,21],[17,21,29,21],[32,21,37,21],[40,21,42,21],
  [11,16,14,16],[14,18,14,20],                                   // security room, in the corner between foyer and court
  [14,22,14,24],                                                 // jail, back to back with it
  [28,8,28,9],[28,12,28,17],[28,20,28,20],                       // court | costume passage
  [33,1,33,2],[33,5,33,12],[33,15,33,26],[33,29,33,32],          // the east wing
  [34,10,35,10],[38,10,42,10],
  [38,1,38,2],[38,5,38,6],[42,3,43,3],[42,6,43,6],[42,9,43,9],   // north-east bathroom
  [24,38,24,39],[27,38,27,39],[29,34,29,35]],                    // street bathroom
 lvl:[[0,0,33,6,1],[34,0,44,10,1],[23,22,33,33,1],[32,35,42,39,-1]],
 st:[[3,7,4,8,'^'],[18,7,20,9,'^'],[30,7,31,8,'^'],[36,11,37,12,'^'],[30,21,31,22,'n'],[21,25,22,26,'>'],[33,27,34,28,'<'],[27,34,28,35,'^'],[38,33,39,34,'^'],[30,36,31,37,'<']], // the last two go down to the cellar
 rug:[[3,24,7,30],[3,10,5,18],[2,3,11,4],[13,3,25,4],[27,3,31,4],[13,14,26,15],[18,10,20,13],[18,16,20,19],[12,27,20,28],[25,25,31,26],[35,14,41,16],[37,25,40,30],
  [4,33,6,33],[14,33,15,33],[27,33,28,33],[21,35,21,36]],        // ways out: cloakroom door, porcelain hall door, terrace to bathroom to street
 put:'P 8 36,f 0 27,v 9 23,f 0 13,v 1 19,s 9 12,'+
  'f 5 0,f 9 0,f 16 0,f 22 0,v 32 6,'+
  's 23 17,v 19 20,G 14 19,G 11 20,G 12 20,G 13 20,'+
  'v 12 32,f 10 30,G 11 24,G 12 24,G 13 24,'+
  's 28 29,f 24 21,'+
  'v 42 32,f 43 26,'+
  'S 41 13,v 34 20,f 36 0,'+
  'k 32 32,w 32 19,D 33 13,D 33 14,X 11 38,'+V('V',12,38,15,39)+','+V('T',3,38,6,39)+','+
  'C 14 11,C 24 11,C 24 18,C 19 24,C 14 30,C 26 24,C 26 30,C 36 25,C 41 28,C 36 19,C 40 20,C 7 10,'+
  'G 41 36,G 41 37,G 33 39,G 34 39,G 42 39,'+                   // cellar: generator, crates, boiler
  'G 18 34,G 9 34,G 1 34,G 19 39,G 11 34,G 12 34,'+              // benches, lamps and the dumpster
  'o 8 31,o 1 23,o 7 17,o 1 9,o 7 2,o 14 1,o 24 1,o 31 1,o 12 9,o 26 13,o 17 17,o 21 12,o 27 20,o 18 32,o 20 23,o 24 28,o 31 29,o 29 14,o 35 31,o 42 23,o 35 17,o 42 19,o 35 8,o 37 6',
 g:[{r:[[22,2],[29,5],[22,5],[14,2]],v:1.2},{r:[[9,3],[2,5],[2,2]],v:1.1,ease:1},{r:[[5,19],[6,12],[2,10],[5,24],[8,29],[5,26]],v:1.1,ease:1},
  {r:[[13,9],[26,9],[26,19],[16,19]],v:1.25},{r:[[31,10],[30,19],[30,24],[24,31],[24,23],[30,24]],v:1.2},{r:[[39,30],[39,23],[38,18],[35,13],[39,23],[35,28]],v:1.2}],
 b:[{r:[[13,31],[13,26],[20,29]]},{r:[[36,8],[40,8],[35,5],[35,2]]}],
 c:[[11,8,.7],[42,22,2.4],[1,1,.6]],
 l:[[33.5,3,33.5,5,0],[36,10.5,38,10.5,1.6],[38,21.5,40,21.5,-1],[10.5,26,10.5,28,2.8]],
 van:[13.5,38.5,0],truck:[4.5,38.5,0],desk:{x:12,z:19,a:Math.PI/2,n:'Security',room:[11,17,13,20]},jail:{x:12,z:23,w:3,d:3,dx:0,dz:1,n:'Jail',room:[11,22,13,24]},
 power:{x:36,z:39,a:Math.PI/2,n:'Cellar',room:[32,35,42,39]},low:[[9,34,.5],[18,34,.5]],eat:[[3,37],[4,37],[5,37],[6,37],[2,36],[4,35],[6,35],[8,38],[1,37],[7,34]],
 wc:[{x:22.5,z:38.5,dx:0,dz:-1,w:2,d:2},{x:25.5,z:38.5,dx:0,dz:-1,w:2,d:2},{x:28.5,z:38.5,dx:0,dz:-1,w:2,d:2},{x:42.5,z:1.5,dx:-1,dz:0,w:2,d:2},{x:42.5,z:4.5,dx:-1,dz:0,w:2,d:2},{x:42.5,z:7.5,dx:-1,dz:0,w:2,d:2}],
 cctv:[{x:9,z:32,a:-2.2,n:'Cloakroom'},{x:9,z:8,a:2.2,n:'Foyer'},{x:1,z:6,a:-.35,n:'Long gallery west'},{x:25,z:1,a:2.5,n:'Balcony'},{x:32,z:1,a:2.5,n:'Long gallery east'},
  {x:27,z:8,a:2.5,n:'Sculpture court'},{x:15,z:22,a:.75,n:'Porcelain hall'},{x:32,z:23,a:2.4,n:'Terrace'},{x:32,z:9,a:1.8,n:'Costume passage'},
  {x:42,z:20,a:-2.3,n:'Vault'},{x:42,z:31,a:-2.4,n:'Packing room'},{x:20,z:34,a:2.7,n:'Street'}],
 bin:{x:11.5,z:34,dx:0,dz:1},chute:[{x:1,z:16,dx:1,dz:0,n:'Foyer'},{x:34,z:23,dx:1,dz:0,n:'Packing room'}],
 master:[[16,0],[5,0],[0,13],[24,21],[43,26]],
 party:{b:[[1,8],[42,30],[11,31]],c:[42,11]},
 roof:[[1,34,20,39,'open'],[22,34,29,39,'flat',3.9],[39,1,43,9,'flat',4.4],[11,17,13,20,'flat',3.3],[11,22,13,24,'flat',3.3],[32,35,42,39,'flat',2.1]],
 looks:[[1,34,20,39,'street'],[22,34,29,39,'tile'],[39,1,43,9,'tile'],[11,17,13,20,'security'],[11,22,13,24,'jail'],[32,35,42,39,'cellar']],
 props:[{k:'bench',x:18,z:34,a:1.5708},{k:'bench',x:9,z:34,a:1.5708},{k:'lamppost',x:1,z:34},{k:'lamppost',x:19,z:39},
  {k:'statue',x:14,z:11,i:0},{k:'statue',x:24,z:18,i:4},{k:'statue',x:26,z:24,i:2},{k:'statue',x:7,z:10,i:5},{k:'statue',x:41,z:28,i:6},{k:'statue',x:36,z:25,i:7},{k:'generator',x:41,z:37,a:Math.PI},{k:'crates',x:34,z:39.5,a:0},{k:'boiler',x:42,z:39}]},
// Follows the real plan, squeezed: x runs east, z runs south. The Cour Napoleon and its pyramid in the middle, open to the street in the west;
// Denon along the south (Grande Galerie by the river, Salle des Etats and the red room behind it, Daru staircase, Galerie d'Apollon at the corner);
// Sully round the Cour Carree in the east (moat and crypt below); Richelieu along the north (Napoleon III rooms, Cour Marly, Cour Khorsabad).
// Floor 0: moat and crypt. Floor 1: street, courts, Sully, Khorsabad. Floor 2: Denon, the Marly terraces and the Napoleon III rooms.
{n:'The Louvre',d:'Three wings, one glass pyramid and a portrait that knows what you did.',par:480,prize:'The Regent Carrot',pz:[40,29],
 tip:'The pyramid is glass: you can see the wardens through it, and they can see you.',
 theme:'louvre',main:1,tall:6,w:58,h:41,a:0,
 room:[[1,1,52,31],[1,32,42,38],[44,35,52,39],[53,1,56,5],[54,17,56,27],[53,17,53,18],[53,26,53,27]],
 wall:[[9,1,9,2],[9,5,9,8],[25,1,25,3],[25,6,25,8],                         // Napoleon III | Marly | Khorsabad
  [1,9,4,9],[7,9,15,9],[19,9,29,9],[32,9,33,9],[35,9,37,9],                 // Richelieu | Cour Napoleon
  [33,5,36,5],[33,7,33,8],                                                  // security room, in the corner of Khorsabad
  [29,1,29,3],[33,1,33,3],                                                  // jail, across from its door
  [37,1,37,2],[37,5,37,8],[37,10,37,10],[37,13,37,19],[37,22,37,27],        // Cour Napoleon | Sully
  [38,6,38,6],[42,6,44,6],[47,6,49,6],[52,6,56,6],[43,7,43,10],[43,13,43,17],[43,20,43,31], // Sully: north rooms, Caryatids, Cour Carree
  [48,1,48,2],[48,5,48,5],[51,1,51,2],[54,1,54,2],                          // Sully bathroom
  [38,16,38,16],[42,16,42,16],[44,15,49,15],[52,15,52,15],[44,24,45,24],[48,24,50,24],
  [38,22,38,24],[42,22,42,24],                                              // the steps up to the Galerie d'Apollon
  [1,27,8,27],[11,27,22,27],[25,27,29,27],[35,27,37,27],                    // Cour Napoleon | Denon
  [14,28,14,31],[27,28,27,29],[27,32,27,33],[37,28,37,29],[37,32,37,33],
  [1,34,5,34],[8,34,21,34],[24,34,38,34],[42,34,42,34],                     // Denon's halls | Grande Galerie
  [15,35,15,35],[15,38,15,38],[31,35,31,35],[31,38,31,38],[3,30,3,32],      // arches along it, and the portrait's own wall
  [44,38,44,39],[47,38,47,39],[50,38,50,39]],                               // riverside bathroom
 lvl:[[0,0,57,40,1],[0,0,12,8,2],[22,0,24,8,2],[0,28,42,39,2],[38,25,42,34,2],[43,34,53,40,2],[44,16,53,31,0],[54,16,56,28,0]],
 st:[[5,8,6,9,'^'],[13,3,14,4,'<'],[20,3,21,4,'>'],[25,4,26,5,'<'],
  [9,26,10,27,'n'],[23,26,24,27,'n'],[30,26,34,28,'n'],[39,23,41,24,'n'],
  [43,18,44,19,'<'],[50,15,51,16,'^'],[51,32,52,34,'n']],
 rug:[[2,2,7,6],[2,36,13,37],[17,36,29,37],[33,36,41,37],[16,30,25,32],[38,26,38,32],[42,26,42,32],[28,4,35,5],[40,2,46,4],[43,36,43,37]],
 put:'P 10 18,s 40 29,'+
  'f 3 31,f 14 30,f 17 27,f 21 27,'+                                        // the portrait, the banquet, the flag, the raft
  'f 5 39,f 11 39,f 19 39,f 28 39,f 36 39,f 11 34,f 29 34,'+                // Grande Galerie
  'v 42 21,s 38 9,v 52 22,s 45 31,f 44 0,'+                                 // Sully
  's 28 1,f 3 0,v 1 7,'+                                                    // Richelieu
  'k 1 1,w 45 23,D 37 30,D 37 31,X 2 20,'+V('V',1,21,2,24)+','+V('T',1,13,2,16)+','+
  'C 32 31,C 32 32,C 40 19,C 38 8,C 39 8,C 41 8,C 42 8,'+                   // the winged statue, the goddess, the caryatids
  'G 56 25,G 56 26,G 56 17,G 54 22,'+                                       // machine room: generator, boiler, crates
  'C 46 19,C 47 19,C 46 20,C 47 20,C 51 19,C 52 19,C 51 20,C 52 20,C 48 28,C 49 28,'+ // moat towers, sphinx
  'C 11 2,C 11 6,C 23 2,C 23 6,C 15 2,C 19 2,C 15 7,C 19 7,'+               // Marly horses and trees
  'C 29 7,C 32 7,C 10 23,C 34 14,C 34 22,o 15 30,'+                                // winged guardians, the king on his horse, court trees
  'o 8 1,o 7 7,o 10 8,o 24 8,o 13 1,o 27 7,o 35 1,o 31 23,o 9 11,o 13 10,o 35 10,o 35 25,o 17 16,o 21 20,o 28 11,'+
  'o 38 14,o 42 14,o 38 1,o 45 5,o 45 8,o 51 13,o 45 26,o 52 30,o 48 23,o 12 28,o 1 28,o 16 33,o 25 33,o 29 33,o 35 32,o 2 35,o 17 38,o 24 38,o 33 35,o 41 38,o 42 25',
 glass:[[30,3,32,3],[33,8,33,8],[36,6,36,8],[4,4,4,4],[47,10,48,11],[5,30,5,30],[5,32,5,32],[40,26,40,27],[40,31,40,32],[19,18,19,18],   // round sofa, fountain, rail, jewel cases, spiral stair
  [15,14,23,14],[15,22,23,22],[15,15,15,16],[15,20,15,21],[23,15,23,16],[23,20,23,21],   // the pyramid, ways in west and east
  [19,11,20,12],[19,24,20,25],[27,18,28,19],                                             // the three small pyramids
  [11,12,12,12],[12,13,12,13],[26,11,27,11],[26,12,26,12],[26,24,27,24],[26,23,26,23],   // pools
  [7,10,7,12],[7,16,7,20],[7,24,7,26],[4,10,4,10],[4,26,4,26],[2,10,3,10]],              // railings to the street, a lamp, a bench and the dumpster
 g:[{r:[[29,24],[13,25],[13,11],[24,10],[25,20]],v:1.25},{r:[[4,36],[29,37],[36,36],[20,36]],v:1.3},
  {r:[[8,29],[12,32],[18,31],[29,30],[35,30],[25,31],[17,29],[11,33]],v:1.2},{r:[[39,33],[38,26],[41,25],[42,33],[34,36],[41,36]],v:1.15},
  {r:[[41,20],[40,10],[42,3],[46,4],[42,2],[34,4],[41,4],[40,13]],v:1.25},{r:[[17,6],[23,4],[17,4],[11,4],[4,2],[2,6],[8,4],[14,3]],v:1.2}],
 b:[{r:[[45,17],[49,22],[49,18]]},{r:[[46,28],[51,26],[51,29],[47,30]]}],
 c:[[8,25,-.6],[42,38,-2.5],[36,1,2.4]],
 l:[[39,34.5,42,34.5,0],[39,22.5,42,22.5,-1],[37.5,3,37.5,5,2.6],[9.5,3,9.5,5,1.4]],
 van:[1.5,22.5,Math.PI/2],truck:[1.5,14.5,Math.PI/2],desk:{x:35,z:7,a:0,n:'Security',room:[34,6,36,8]},jail:{x:31,z:2,w:3,d:3,dx:0,dz:1,n:'Jail',room:[30,1,32,3]},
 power:{x:56,z:21,a:0,n:'Machine room',room:[54,17,56,27]},
 low:[[7,10,.85],[7,11,.85],[7,12,.85],[7,16,.85],[7,17,.85],[7,18,.85],[7,19,.85],[7,20,.85],[7,24,.85],[7,25,.85],[7,26,.85],[5,30,.9],[5,32,.9],[4,26,.5],
  [11,12,.3],[12,12,.3],[12,13,.3],[26,11,.3],[27,11,.3],[26,12,.3],[26,24,.3],[27,24,.3],[26,23,.3]],eat:[[3,13],[3,14],[3,15],[3,16],[4,12],[5,14],[5,16],[4,18],[3,18],[5,12]],
 wc:[{x:45.5,z:38.5,dx:0,dz:-1,w:2,d:2},{x:48.5,z:38.5,dx:0,dz:-1,w:2,d:2},{x:51.5,z:38.5,dx:0,dz:-1,w:2,d:2},{x:49.5,z:1.5,dx:0,dz:1,w:2,d:2},{x:52.5,z:1.5,dx:0,dz:1,w:2,d:2},{x:55.5,z:1.5,dx:0,dz:1,w:2,d:2}],
 cctv:[{x:1,z:26,a:-1.2,n:'Street'},{x:36,z:10,a:2.5,n:'Pyramid court'},{x:1,z:38,a:-.2,n:'Grande Galerie west'},{x:42,z:35,a:2.9,n:'Grande Galerie east'},{x:13,z:33,a:-2.7,n:'Salle des Etats'},
  {x:15,z:33,a:-.6,n:'Red room'},{x:36,z:33,a:-2.4,n:'Daru staircase'},{x:42,z:28,a:2.4,n:'Galerie d\'Apollon'},{x:38,z:21,a:-.9,n:'Goddess bay'},{x:52,z:14,a:-2.5,n:'Cour Carree'},
  {x:52,z:23,a:-2.75,n:'Moat'},{x:52,z:25,a:2.6,n:'Crypt'},{x:24,z:1,a:2.6,n:'Cour Marly'},{x:1,z:8,a:-.7,n:'Napoleon rooms'},{x:26,z:8,a:-.8,n:'Cour Khorsabad'}],
 bin:{x:2.5,z:10,dx:0,dz:1},chute:[{x:17,z:1,dx:0,dz:1,n:'Cour Marly'},{x:52,z:10,dx:-1,dz:0,n:'Cour Carree'}],
 master:[[3,31],[14,30],[17,27],[21,27],[28,39],[11,39]],
 pics:{'3 31':100,'14 30':101,'17 27':102,'21 27':103,'28 39':104,'11 39':105},
 party:{b:[[1,33],[52,14],[26,1]],c:[36,24]},
 roof:[[1,10,36,26,'open'],[44,7,52,14,'open'],[10,1,24,8,'glass'],[26,1,36,8,'glass'],[34,6,36,8,'flat',4.5],[30,1,32,3,'flat',4.5],[1,35,42,38,'vault'],[38,25,42,33,'vault'],
  [1,28,13,33,'lay'],[15,28,26,33,'lay'],[28,27,36,33,'lay'],[1,1,8,8,'lay'],[38,1,47,5,'lay'],[49,1,56,5,'flat',4.6],[38,7,42,21,'flat',4.8],
  [44,16,52,23,'low',3.5],[44,25,52,31,'low',3.5],[53,17,56,27,'flat',2.9],[44,35,52,39,'flat',5.4]],
 looks:[[34,6,36,8,'security'],[30,1,32,3,'jail'],[1,10,36,26,'facade'],[44,7,52,14,'facade'],[10,1,24,8,'marly'],[26,1,36,8,'marly'],[1,35,42,38,'galerie'],[38,25,42,33,'apollon'],[1,28,13,33,'etats'],[15,28,26,33,'rouge'],
  [28,28,36,33,'stone'],[1,1,8,8,'crimson'],[38,1,47,5,'sage'],[49,1,56,5,'tile'],[38,7,42,15,'caryatid'],[38,17,42,24,'stone'],[44,16,52,23,'moat'],[44,25,52,31,'crypt'],[53,17,56,27,'cellar'],[44,35,52,39,'tile']],
 props:[{k:'pyramid',x0:15,z0:14,x1:24,z1:23,h:5.6,door:'x'},{k:'pyramid',x0:19,z0:11,x1:21,z1:13,h:1.25},{k:'pyramid',x0:19,z0:24,x1:21,z1:26,h:1.25},{k:'pyramid',x0:27,z0:18,x1:29,z1:20,h:1.25},
  {k:'spiral',x:19,z:18},{k:'pool',x:13,z:12,sx:-1,sz:1},{k:'pool',x:26,z:11,sx:1,sz:1},{k:'pool',x:26,z:25,sx:1,sz:-1},
  {k:'fence',x:7,z0:10,z1:13},{k:'fence',x:7,z0:16,z1:21},{k:'fence',x:7,z0:24,z1:27},{k:'lamppost',x:4,z:10},{k:'bench',x:4,z:26,a:-1.5708},
  {k:'victory',x:32.5,z:32,a:-1.5708},{k:'goddess',x:40.5,z:19.5,a:-1.5708},{k:'caryatids',z:8},{k:'tower',x:47,z:20},{k:'tower',x:52,z:20},{k:'sphinx',x:49,z:28.5,a:3.1416},
  {k:'horse',x:11,z:2,a:0},{k:'horse',x:11,z:6,a:0},{k:'horse',x:23,z:2,a:3.1416},{k:'horse',x:23,z:6,a:3.1416},{k:'tree',x:15,z:2},{k:'tree',x:19,z:2},{k:'tree',x:15,z:7},{k:'tree',x:19,z:7},
  {k:'guardian',x:29,z:7,a:-1.5708},{k:'guardian',x:32,z:7,a:-1.5708},{k:'king',x:10,z:23,a:3.1416},{k:'tree',x:34,z:14},{k:'tree',x:34,z:22},
  {k:'sofa',x:4,z:4},{k:'chandelier',x:4.5,z:4.5},{k:'fountain',x:48,z:11},{k:'rail',x:5,z0:30,z1:33},{k:'generator',x:56,z:26,a:Math.PI},{k:'boiler',x:56,z:17},{k:'crates',x:54.5,z:22,a:Math.PI/2},{k:'case',x:40,z0:26,z1:28},{k:'case',x:40,z0:31,z1:33}]}
];
})();
