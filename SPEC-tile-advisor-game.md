# SPEC: original tile-laying game with placement advisor

## Game loop
- The TV and joined phones show a lobby first; the host starts once at least two players joined.
- The board opens full screen after start; the lobby QR and room code leave the TV layout.
- The TV header keeps each player's score and remaining meeples visible during play.
- 2–4 players take turns drawing a landscape tile and choosing one legal board location
  and one of four rotations.
- Every neighboring north/east/south/west edge must match by feature: road to road,
  city to city, and field to field. City tiles include cap, corner, straight, and
  three-sided shapes; connected city edges on one tile form one scoring segment.
- The TV board is a fixed 15×15 grid anchored on the starting tile. Every slot has the
  same tile dimensions, and legal placements are marked without moving existing tiles.
- The phone shows every legal placement, paged,
  with row/column, rotation, immediate points and estimated feature value.
- The game auto-scores completed roads and cities; abbeys score as surrounding spaces fill.
  Incomplete features score their partial value at the end of the deck.
- The TV shows the shared tile board and live scores. Private card/choice information stays
  in the current player's phone scene.
- All rule state and scoring are deterministic and run on the TV.

## Estimator
Candidate recommendations rank by immediate points, then feature closure, then adjacency.
The UI labels projected points as estimates; only automatic scoring changes the score.

## Acceptance
- Edge compatibility is enforced on all four sides for every rotation and city shape.
- The TV grid stays centered and all tile slots keep a constant size through a full game.
- Advisor enumerates legal cells and rotations and reports predicted immediate/future points.
- City, road, abbey, endgame partial scoring and final ranking have smoke coverage.
- Generated tile artwork renders on TV and phone in the emulator.
