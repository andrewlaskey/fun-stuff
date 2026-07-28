export interface AvatarLayerDef {
    type: string;
    file: string;
    multiplier: number;
    offset: number;
    numVariants: number;
    totalVariants: number;
}

// One source of truth for the avatars experiment's name -> face mapping, shared
// with anywhere else that needs to resolve the same name to the same face
// (e.g. mellings rendering avatars in Pixi). Keep multiplier/offset/variant
// counts in sync with src/experiments/avatars/avatar_shapes/ - changing them
// changes every existing name's face.
export const AVATAR_LAYER_DEFS: AvatarLayerDef[] = [
    { type: 'faces', file: 'face', multiplier: 17, offset: 6, numVariants: 14, totalVariants: 14 },
    { type: 'beards', file: 'beard', multiplier: 3, offset: 2, numVariants: 6, totalVariants: 14 },
    { type: 'eyes', file: 'eye', multiplier: 22, offset: 9, numVariants: 14, totalVariants: 14 },
    { type: 'mouths', file: 'mouth', multiplier: 11, offset: 4, numVariants: 14, totalVariants: 14 },
    { type: 'noses', file: 'nose', multiplier: 4, offset: 7, numVariants: 14, totalVariants: 14 },
    { type: 'hair', file: 'hair', multiplier: 8, offset: 1, numVariants: 14, totalVariants: 14 },
];

export const strToNum = (str: string, multiplier: number, offset: number): number => {
    let result = 0;
    for (let i = 0; i < str.length; i++) {
        result += str.charCodeAt(i) * multiplier + offset;
    }
    return result;
};

export interface ResolvedAvatarLayer {
    type: string;
    file: string;
    n: number;
}

// Resolves a name straight to concrete file numbers, skipping layers that land
// on an empty slot (e.g. most names have no beard, since beards only fill 6 of
// 14 slots). This is what a static (non-animated) renderer wants; Avatar.vue
// instead feeds the raw per-layer index to AvatarElement, which animates
// between variants itself.
export const resolveAvatarLayers = (name: string): ResolvedAvatarLayer[] => {
    const layers: ResolvedAvatarLayer[] = [];
    for (const layer of AVATAR_LAYER_DEFS) {
        const n = (strToNum(name, layer.multiplier, layer.offset) % layer.totalVariants) + 1;
        if (n > layer.numVariants) continue;
        layers.push({ type: layer.type, file: layer.file, n });
    }
    return layers;
};
