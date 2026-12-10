# Paint by numbers finder

Pick a number and every area on the canvas marked with that number lights up. Click the picture to get a zoom box, and click again to put it away.

Use the switch above the picture, or press O, to flip between the canvas photo and the kit's finished picture. The highlights stay on, so you can see what color each numbered area should end up.

The finished picture, from the kit's listing, is in `app/public/original.webp`.

## Use it for your own painting

If you want to adapt this to work for your own photos, feel free to fork this repo, upload new photos, and have your preferred LLM make the updates to the files.

This repo exists to hopefully help others with an idea, not necessarily to provide ALL the tools to do so. It should get you about 90% of the way there. I built this on my own and thought it would be helpful for others.

## Run it

```sh
.venv/bin/python work/label_server.py
```

Then open http://localhost:8642. Pick **Find** or **Edit** at the top of the page. A plain static server (`python3 -m http.server 8642 --directory app/public`) also works for Find, but Edit can't save there and says so.

## Label missing numbers

Switch to **Edit** (or open http://localhost:8642/#edit). Areas with no number are tinted pink. The label map rebuilds in a couple of seconds after each change, and everything is saved to `work/hand_numbers.json`.

- **Fill area:** pick a number and click an area to give the whole area that number. Click a dot to remove it.
- **Paint:** pick a number and drag to paint it by hand where the outlines are wrong or hidden under paint.
- **Erase:** drag to clear numbers from where you drag.
- **Shape:** click to drop points around an area, then fill it with the picked number or erase everything inside. Backspace removes the last point and Esc clears them.
- **Undo** removes the last change.
- **Zoom:** with the pointer over the picture, pinch, Cmd+scroll, or press Cmd+plus, Cmd+minus, or Cmd+0 to zoom just the picture.
- The finished-picture switch works here too, so you can label areas while looking at the colors they should be.

## How the data was made

- `work/photo1..6.jpg` are the six canvas photos, which overlap to cover the whole canvas and are stitched into one image.
- `work/detect_all.py` finds where the printed numbers are (RapidOCR boxes).
- `work/classify.py` reads each number with a classifier trained on hand-labeled crops, and `work/rev_labels.txt` holds the review fixes.
- `work/finalize.py` writes `work/numbers.json`, the final list of numbers and their positions.
- `work/mosaic_pairs.py` matches points between overlapping photos, `work/mosaic_solve.py` lines the photos up, and `work/mosaic_warp.py` bends each one slightly so the overlaps agree.
- `work/mosaic.py` stitches the photos into one squared-up image of the canvas (`work/mosaic.png`) and moves every number onto it. Run it from the project root with `PYTHONPATH=work`.
- `work/eye_numbers.json` holds numbers OCR missed, read by eye from close-ups of the photos.
- `work/regions.py` grows each number out to its outlined area, and `work/export.py` writes the app's image and label map.

## Known gaps

- Numbers hidden under paint, or too blurry to read, have no highlight until someone labels them by hand.
- The top-right corner and the thin left and right edges are hard to read in every photo.
- Paint texture sometimes breaks an area into speckles or lets it spill into a neighbor.

## Later

- Hover over the photo to see which number is at that spot. The label maps already store a number per pixel, so this is a lookup on mouse move.
