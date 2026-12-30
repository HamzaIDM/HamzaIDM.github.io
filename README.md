# hamzaidm.github.io

My portfolio, in French and English: **https://hamzaidm.github.io**

A 7-step tour flies a camera over a 3D relief of Morocco, one step per click (Next / Back buttons, arrow keys, one wheel turn or one swipe), from Fès, where I studied first, to Casablanca and the EHTP. At Fès, a slider rebuilds the relief of Morocco from 1 to 60 layers of a singular value decomposition, next to the real one. At Casablanca, the map turns into a small travelling-salesman game: a truck starts in Casablanca, delivers to six cities and comes back; a line on the card says what to do next, and the end compares your route with the shortest of the 360 possible ones. Then the same question with 40 cities: a random route untangles, one city moved at a time. Each step shows a picture first; "Read more" opens the text.

## How it is built

- Three.js (WebGL): the relief is a height map displaced in a vertex shader, with contour lines, coast and border drawn in the fragment shader.
- `modes.bin` (82 KB) holds 60 layers of the relief, one signed byte per value, built by `tools/make_modes.py`. The page adds or removes layers in a single-channel texture, and the shader blends it with the real relief.
- The 40-city route is computed in the page by relocation: move the city that saves the most, until no move helps. The shortest route shown beside it was found and proven once with an exact solver (HiGHS).
- The fake-website figures come from my machine learning course project: 905 of 917 fake pages found on the test set, and 240 of these 905 after three simulated changes.
- On a phone, the picture and a short text are on screen together, and the scene is drawn only while something moves ([rendering on demand](https://threejs.org/manual/en/rendering-on-demand.html)): at rest it draws nothing. The text version, also chosen for visitors who ask their browser to save data, does not download the 3D scene.
- The route at the bottom is a slider: drag the plane to fly the camera along the path.
- The camera follows a Catmull-Rom path; each step eases the camera to its keyframe, and the scene is framed in the part of the screen the text leaves free (`camera.setViewOffset`).
- A "Text version" button shows the same content as a normal scrolling page, without the 3D scene.
- No framework, no build step: plain HTML, CSS and ES modules.
- Data: `tools/make_terrain.py` builds `terrain.webp` from Terrarium elevation tiles (AWS Open Data) and Natural Earth borders; `tools/make_pictures.py` builds the pictures of the text version; the 40 cities come from OpenStreetMap; `tools/make_data.py` builds `data.js` from the internship results.
- Without WebGL, the page falls back to plain readable text. With "reduce motion" switched on, the tour stays but nothing slides: each step shows its final state at once.

## Run locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```
