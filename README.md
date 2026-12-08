# Paint by numbers finder

Pick a number and every area on the canvas marked with that number lights up.

## Run it

```sh
python3 -m http.server 8642 --directory app/public
```

Then open http://localhost:8642.

## How the data was made

- `work/photo1..6.jpg` are the six canvas photos, which overlap to cover the whole canvas.
- `work/detect_all.py` finds where the printed numbers are (RapidOCR boxes).
- `work/classify.py` reads each number with a classifier trained on hand-labeled crops, and `work/rev_labels.txt` holds the review fixes.
- `work/finalize.py` writes `work/numbers.json`, the final list of numbers and their positions.
- `work/regions.py` grows each number out to its outlined area, and `work/export.py` writes the app's photos and label maps.

## Known gaps

- Numbers hidden under paint, or too blurry to read, have no highlight.
- The top-right corner and the thin left and right edges are hard to read in every photo.
- Paint texture sometimes breaks an area into speckles or lets it spill into a neighbor.

## Later

- Hover over the photo to see which number is at that spot. The label maps already store a number per pixel, so this is a lookup on mouse move.
- Click an area to fix a wrong or missing number.
