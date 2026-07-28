import { Container, Graphics } from 'pixi.js';
import { resolveAvatarLayers } from './avatarIdentity';

// avatar_shapes/*.svg are all traced against this canvas (see
// src/experiments/avatars/scripts/png_to_svg.py).
const SOURCE_WIDTH = 440;
const SOURCE_HEIGHT = 490;

export type AvatarSvgLookup = (type: string, file: string, n: number) => string | undefined;

// Builds a composited avatar (face -> beard -> eyes -> mouth -> nose -> hair,
// matching Avatar.vue's stacking order) as a Pixi Container, scaled to sizePx
// wide with the source aspect ratio preserved.
//
// Pixi's Graphics#svg() parses path/fill data but silently ignores the
// <g transform="translate(0,490) scale(0.1,-0.1)"> every avatar_shapes SVG
// carries (baked in by potrace, converting its internal 1/10px flipped-Y
// coordinates to real pixel space). That transform is constant across every
// generated file, so it's re-applied manually here instead of relying on Pixi
// to read it - without this the shape renders 10x too big, upside down, and
// unpositioned.
export function buildAvatarGraphics(name: string, getSvg: AvatarSvgLookup, sizePx: number): Container {
    const outer = new Container();
    const inner = new Container();
    inner.scale.set(0.1, -0.1);
    inner.position.set(0, SOURCE_HEIGHT);
    outer.addChild(inner);

    for (const layer of resolveAvatarLayers(name)) {
        const svgText = getSvg(layer.type, layer.file, layer.n);
        if (!svgText) continue;
        const graphics = new Graphics();
        graphics.svg(svgText);
        inner.addChild(graphics);
    }

    outer.scale.set(sizePx / SOURCE_WIDTH);
    return outer;
}
