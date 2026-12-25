# hamzaidm.github.io

My portfolio, in French and English: **https://hamzaidm.github.io**

A 7-step tour flies a camera over a 3D relief of Morocco, one step per click (Next / Back buttons, arrow keys, one wheel turn or one swipe), from Fès, where I studied first, to Casablanca and the EHTP. At Fès, a click lets a drop of water fall on the real relief: it follows the steepest slope and joins the rivers. At Casablanca, the map turns into a small travelling-salesman game: a truck starts in Casablanca, delivers to six cities and comes back; a line on the card says what to do next, and the end compares your route with the shortest of the 360 possible ones. Each step shows a picture first; "Read more" opens the text.

## How it is built

- Three.js (WebGL): the relief is a height map displaced in a vertex shader, with contour lines, coast and border drawn in the fragment shader; 4,200 wind particles follow a stream function.
- The rivers around Fès are computed in the page from the heights alone (`flow.js`, 480 × 471 cells of 460 m): fill the hollows ([priority flood](https://arxiv.org/abs/1511.04463)), send the water of each cell to the neighbour with the steepest slope down, and count how many cells drain through each one. Compared with the Sebou in OpenStreetMap over about 200 km, half of the computed river is within 230 m and all of it within 1 km, except in the flat plain to the west, at the faded edge of the relief.
- The route at the bottom is a slider: drag the plane to fly the camera along the path.
- The camera follows a Catmull-Rom path; each step eases the camera to its keyframe, and the scene is framed in the part of the screen the text leaves free (`camera.setViewOffset`).
- A "Text version" button shows the same content as a normal scrolling page, without the 3D scene.
- No framework, no build step: plain HTML, CSS and ES modules.
- Data: `tools/make_terrain.py` builds `terrain.png` from Terrarium elevation tiles (AWS Open Data) and Natural Earth borders; `tools/make_fes.py` builds `fes.webp`, the finer heights around Fès, from the same tiles; `tools/make_data.py` builds `data.js` from the internship results.
- Without WebGL, the page falls back to plain readable text. With "reduce motion" switched on, the tour stays but nothing slides or falls: each step shows its final state at once.

## Run locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```
