<div align="center">

<img src="icon.svg" alt="" width="56">

# Lys

A lily drawn in points and lines. Shape it, then step inside.

**[Open Lys](https://fwboa.github.io/lys/)**

[Inspiration](#inspiration) • [In the scene](#in-the-scene) • [Shape your own](#shape-your-own) • [Run it locally](#run-it-locally) • [How it works](#how-it-works)

![A crimson lily made of points and fine lines on black, with one withered bloom](preview.png)

</div>

## Inspiration

Lys is inspired by **[lily](https://github.com/Kenzamn/lily) by [Kenzamn](https://github.com/Kenzamn)**, a WebGL lily made of tiny points and thin lines on black. The mood comes from there: the dark, the pale hairs along the petals, the threads strung behind the blooms, the withered flower beside the open ones.

The code here is written from scratch. Two other influences shaped the rest: teamLab's [Flowers and People](https://www.teamlab.art/w/flowersandpeople/), where flowers answer to visitors, and Macoto Murayama's [Inorganic Flora](https://macotomurayama.com/project-type/inorganic-flora), behind the X-ray material.

## In the scene

| Do this | What happens |
| --- | --- |
| Move the pointer | Petals bend away, then spring back |
| Drag | You turn around the flower |
| Scroll or pinch | You travel into the flower. Drag again to look out from inside |
| Click a petal | It falls, floats on the water, and grows back |
| Stay still | A field of lilies appears out of the dark |

The interface fades when you stop moving. `Space` pauses, `H` opens the controls, `Esc` closes them, and `Cmd/Ctrl + Z` undoes a change.

## Shape your own

Press **Shape**. Every change morphs the living flower.

- **Species**: eight lilies modelled on real ones, from the trumpet of *Lilium regale* to the curled-back petals of *Lilium martagon*, plus the house lily, Lys.
- **Material**: points and lines, threads, silk or X-ray.
- **Form, Colour, Markings, Heart, Plant, World**: every trait, one slider or colour at a time. Lower **Darkness** in World to bring in daylight, mist and water.
- **Life**: from bud to withered. **Play** runs the whole cycle.

**Random** crosses two species, **Link** copies an address that contains your lily, and **Save** exports a 4K image.

![Six lilies in X-ray, threads, points and silk, at different hours](previews/matter.jpg)

## Run it locally

Open `index.html` in a recent browser. There is nothing to install or build.

> [!NOTE]
> Lys needs WebGL 2 with hardware acceleration. It lowers its own resolution when a device struggles.

## How it works

No libraries, no 3D models. A petal is a flat grid; the vertex shader bends it into shape from the flower's traits on every frame, which is why any lily can morph into any other.

| File | Role |
| --- | --- |
| `genome.js` | Traits, species and random crosses. Add a species or a slider here |
| `shaders.js` | Petals, stems, water, sky and lens, in GLSL |
| `main.js` | Planting, camera, interaction and controls |
| `sound.js` | Sound generated in the browser |

The typeface is [Anybody](https://github.com/Etcetera-Type-Co/Anybody), under the SIL Open Font License ([text](fonts/OFL.txt)).
