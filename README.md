# hamzaidm.github.io

My portfolio, in French and English: **https://hamzaidm.github.io**

A 7-step tour flies a camera over a 3D relief of Morocco, one step per click (Next / Back buttons, arrow keys, one wheel turn or one swipe), from Fès, where I studied first, to Casablanca and the EHTP. At Fès, a slider changes one angle and redraws a whole zellige pattern. At Casablanca, the map turns into a small travelling-salesman game: a truck starts in Casablanca, delivers to six cities and comes back; a line on the card says what to do next, and the end compares your route with the shortest of the 360 possible ones. Each step shows a picture first; "Read more" opens the text.

## How it is built

- Three.js (WebGL): the relief is a height map displaced in a vertex shader, with contour lines, coast and border drawn in the fragment shader; 4,200 wind particles follow a stream function.
- The zellige is computed, not drawn by hand: on a tiling of octagons and squares, two lines leave the middle of each side at the chosen angle, and the points where they meet make the stars (E. H. Hankin's "polygons in contact" method, described by [Craig S. Kaplan](https://cs.uwaterloo.ca/~csk/publications/Papers/kaplan_2005.pdf)).
- The route at the bottom is a slider: drag the plane to fly the camera along the path.
- The camera follows a Catmull-Rom path; each step eases the camera to its keyframe, and the scene is framed in the part of the screen the text leaves free (`camera.setViewOffset`).
- A "Text version" button shows the same content as a normal scrolling page, without the 3D scene.
- No framework, no build step: plain HTML, CSS and ES modules.
- Data: `tools/make_terrain.py` builds `terrain.png` from Terrarium elevation tiles (AWS Open Data) and Natural Earth borders; `tools/make_data.py` builds `data.js` from the internship results.
- Without WebGL, or with reduced motion, the page falls back to plain readable text.

## Run locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```
