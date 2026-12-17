# hamzaidm.github.io

My portfolio, in French and English: **https://hamzaidm.github.io**

Scrolling flies a camera over a 3D relief of Morocco, from Fès, where I studied first, to Casablanca and the EHTP. Above Casablanca, eight columns show the eight AI weather models from my internship at the national weather service (DGM): press "Correct" to see each error after bias correction, or move through the day to see the bias by hour.

## How it is built

- Three.js (WebGL): the relief is a height map displaced in a vertex shader, with contour lines, coast and border drawn in the fragment shader; 4,200 wind particles follow a stream function.
- The camera follows a Catmull-Rom path tied to scroll progress (Lenis for smooth scrolling).
- No framework, no build step: plain HTML, CSS and ES modules.
- Data: `tools/make_terrain.py` builds `terrain.png` from Terrarium elevation tiles (AWS Open Data) and Natural Earth borders; `tools/make_data.py` builds `data.js` from the internship results.
- Without WebGL, or with reduced motion, the page falls back to plain readable text.

## Run locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```
