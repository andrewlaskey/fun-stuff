<script setup lang="ts">
import { defineProps, computed } from 'vue'
import AvatarElement from './AvatarElement.vue';
import { AVATAR_LAYER_DEFS, strToNum, type AvatarLayerDef } from '../../../utils/avatarIdentity';

export interface AvatarProps {
    inputName?: string;
    renderSingleVariant?: boolean;
}

const { inputName = '', renderSingleVariant = false } = defineProps<AvatarProps>();

const getLayerDef = (type: string): AvatarLayerDef => {
    const def = AVATAR_LAYER_DEFS.find((layer) => layer.type === type);
    if (!def) throw new Error(`Unknown avatar layer type: ${type}`);
    return def;
};

const faceDef = getLayerDef('faces');
const beardDef = getLayerDef('beards');
const hairDef = getLayerDef('hair');
const eyesDef = getLayerDef('eyes');
const noseDef = getLayerDef('noses');
const mouthDef = getLayerDef('mouths');

const faceIndex = computed(() => {
    return strToNum(inputName, faceDef.multiplier, faceDef.offset);
});
const beardIndex = computed(() => {
    return strToNum(inputName, beardDef.multiplier, beardDef.offset);
});
const hairIndex = computed(() => {
    return strToNum(inputName, hairDef.multiplier, hairDef.offset);
});
const eyesIndex = computed(() => {
    return strToNum(inputName, eyesDef.multiplier, eyesDef.offset);
});
const noseIndex = computed(() => {
    return strToNum(inputName, noseDef.multiplier, noseDef.offset);
});
const mouthIndex = computed(() => {
    return strToNum(inputName, mouthDef.multiplier, mouthDef.offset);
});
</script>

<template>
    <div class="avatar">
        <AvatarElement
            element-type="faces"
            file-name="face"
            :active-index="faceIndex"
            :num-variants="faceDef.numVariants"
            :render-single-variant="renderSingleVariant"
        />
        <AvatarElement
            element-type="beards"
            file-name="beard"
            :active-index="beardIndex"
            :num-variants="beardDef.numVariants"
            :empty-slots="beardDef.totalVariants - beardDef.numVariants"
            :delay="0.1"
            :render-single-variant="renderSingleVariant"
        />
        <AvatarElement
            element-type="eyes"
            file-name="eye"
            :active-index="eyesIndex"
            :num-variants="eyesDef.numVariants"
            :delay="0.07"
            :render-single-variant="renderSingleVariant"
        />
        <AvatarElement
            element-type="mouths"
            file-name="mouth"
            :active-index="mouthIndex"
            :num-variants="mouthDef.numVariants"
            :delay="0.12"
            :render-single-variant="renderSingleVariant"
        />
        <AvatarElement
            element-type="noses"
            file-name="nose"
            :active-index="noseIndex"
            :num-variants="noseDef.numVariants"
            :delay="0.15"
            :render-single-variant="renderSingleVariant"
        />
        <AvatarElement
            element-type="hair"
            file-name="hair"
            :active-index="hairIndex"
            :num-variants="hairDef.numVariants"
            :render-single-variant="renderSingleVariant"
        />
    </div>
</template>

<style>
    .avatar {
        position: relative;
        width: 360px;
        height: 400px;
        padding-bottom: 2rem;
    }
</style>