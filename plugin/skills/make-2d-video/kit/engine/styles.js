// engine/styles.js — colour moods + switchable visual styles.
// A MOOD is the lighting situation of a location (day, dusk, night, storm, interiors, void).
// A STYLE re-grades every mood (palette overrides + a lift/gamma/gain colour grade on the final frame + post settings).
// grade: contrast (around mid-grey), sat (saturation), lift/gamma/gain per RGB channel (lift tints shadows, gain tints highlights).
// Scenes must take colours from mood()/S() so a style switch re-themes the whole video.

export const BASE_MOODS = {
  day:          { sky: ['#8fb0d8', '#cfdcea', '#efe3d2'], ambient: '#6f7d96', key: '#fff3dc', rim: '#fff1d6', wall: '#8d8496', floor: '#5f5866', dark: '#2f2a36', practical: '#ffe2a8', grass: '#4f8a55', road: '#5d5a66', fog: '#dfe4f0' },
  golden:       { sky: ['#6b5a8e', '#e89a6a', '#f9d49c'], ambient: '#4a3a50', key: '#ffcf8f', rim: '#ffc68a', wall: '#5a3a34', floor: '#45302a', dark: '#2a1814', practical: '#ffe7b0', grass: '#4d6b3c', road: '#4a3c40', fog: '#f0c49a' },
  dusk:         { sky: ['#3d3360', '#8a5a86', '#e8956b', '#f7cf98'], ambient: '#3b2b3d', key: '#ffc68a', rim: '#ffc68a', wall: '#4a3646', floor: '#3d2c38', dark: '#231a27', practical: '#ffd59a', grass: '#3d5a48', road: '#3a3040', fog: '#c08a8a' },
  night:        { sky: ['#0b1028', '#1d2550', '#3a3570'], ambient: '#1e2444', key: '#c9d4ff', rim: '#a9b8ff', wall: '#262a46', floor: '#1b1e33', dark: '#0f1122', practical: '#ffb860', grass: '#22433a', road: '#24263a', fog: '#3a4270' },
  storm:        { sky: ['#141a33', '#2a3358', '#3d4670'], ambient: '#232a48', key: '#dfe6ff', rim: '#cfd9ff', wall: '#2b3150', floor: '#1c2238', dark: '#0d1020', practical: '#bcd0ff', grass: '#25483e', road: '#232838', fog: '#4a5580' },
  interiorWarm: { sky: ['#c98a74', '#f2b585', '#f7cf98'], ambient: '#4a3646', key: '#ffd59a', rim: '#ffcf8f', wall: '#4f3a40', floor: '#3a2a2e', dark: '#21171c', practical: '#ffd28a', grass: '#3d5a48', road: '#3a3040', fog: '#a87a70' },
  interiorCool: { sky: ['#2a3560', '#5a6aa0'], ambient: '#2a2c48', key: '#cbd6ff', rim: '#b8c6ff', wall: '#2e3150', floor: '#22243a', dark: '#121426', practical: '#9fe0ff', grass: '#22433a', road: '#24263a', fog: '#4a5080' },
  void:         { sky: ['#0a0e1a', '#121a2e'], ambient: '#151c30', key: '#ffffff', rim: '#8fb8e8', wall: '#121a2e', floor: '#0d1322', dark: '#070a12', practical: '#ffd47e', grass: '#1d3a33', road: '#151a28', fog: '#1d2740' },
};

const UI = { card: 'rgba(18,28,48,.94)', cardLine: 'rgba(150,180,230,.25)', text: '#9fb6d8', sub: '#6f84a6', accent: '#ff6f61', gold: '#ffd47e', cream: '#fff1dc', blueprint: '#8fb8e8', bpBg: '#0b1324', good: '#5fd39a' };

export const STYLES = {
  dusk: {
    name: 'Cinematic Dusk', desc: 'Reference look: mauve-purple shadows, amber key light, cream rim light, soft grain, 2:1 letterbox.',
    ink: '#0e0b12', inkFar: '#2b2333', feature: '#f4efe6', rimWidth: 4, ui: UI,
    grade: { contrast: 1.0, sat: 1.0, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], vignette: 0.55, grain: 0.055, bloom: 0.55 },
    moods: {},
  },
  midnight: {
    name: 'Midnight Blue', desc: 'Cold navy world, blue-white rim light, sodium-orange practical lights, rain-friendly, higher contrast.',
    ink: '#0a0c16', inkFar: '#232a40', feature: '#eef3ff', rimWidth: 4, ui: { ...UI, accent: '#ff8a5c', gold: '#ffc66e' },
    grade: { contrast: 1.06, sat: 0.8, lift: [0.0, 0.025, 0.09], gamma: [0.92, 0.98, 1.08], gain: [0.84, 0.95, 1.15], vignette: 0.65, grain: 0.06, bloom: 0.7 },
    moods: { dusk: { sky: ['#141a3a', '#2c3470', '#5a5aa0', '#c08aa0'], key: '#d8dcff', rim: '#b8c8ff', wall: '#2a2c4a', floor: '#1e2036' }, golden: { rim: '#ffd6a8' }, interiorWarm: { wall: '#3a3448', sky: ['#5a5a90', '#c09ab0'] } },
  },
  golden: {
    name: 'Golden Hour', desc: 'Warm orange-and-teal daylight, big sun glows, brighter mid-tones, warm cream rim light.',
    ink: '#120c0a', inkFar: '#3a2a26', feature: '#fff6e6', rimWidth: 4.5, ui: { ...UI, card: 'rgba(30,26,40,.92)', accent: '#ff7a4a' },
    grade: { contrast: 1.04, sat: 1.18, lift: [0.035, 0.015, 0.0], gamma: [1.1, 1.04, 0.94], gain: [1.12, 1.02, 0.8], vignette: 0.45, grain: 0.045, bloom: 0.75 },
    moods: { night: { sky: ['#14183a', '#2e2c5a', '#6a4a6a'], rim: '#ffcf9a' }, dusk: { sky: ['#4a3a6a', '#d0786a', '#f2a46a', '#fbd8a0'] } },
  },
  neon: {
    name: 'Neon Noir', desc: 'Deep blacks, magenta + teal two-tone rim lights, glowing signage, strong bloom, cool shadows.',
    ink: '#07060c', inkFar: '#1e1830', feature: '#f6f0ff', rimWidth: 4, ui: { ...UI, card: 'rgba(14,10,28,.94)', cardLine: 'rgba(200,120,255,.3)', text: '#c9a8ff', accent: '#ff4fa3', gold: '#5ff2e8', blueprint: '#7fe8ff' },
    grade: { contrast: 1.15, sat: 1.4, lift: [0.01, 0.0, 0.04], gamma: [1.0, 0.9, 1.06], gain: [1.12, 0.86, 1.18], vignette: 0.7, grain: 0.06, bloom: 0.9 },
    moods: { dusk: { sky: ['#120a2a', '#3a1a5a', '#a03a8a', '#ff7a9a'], rim: '#ff6ac8', key: '#ff8ad0', practical: '#5ff2e8' }, night: { sky: ['#06061a', '#140f3a', '#2a1a5a'], rim: '#5ff2e8', practical: '#ff4fa3' }, interiorWarm: { rim: '#ff7ab8', practical: '#5ff2e8', wall: '#2a1e3a' }, day: { rim: '#7ff0ff' } },
  },
  storybook: {
    name: 'Soft Storybook', desc: 'Lighter pastel palette, lower contrast, lavender shadows, gentle paper grain — friendlier, family tone.',
    ink: '#1a1622', inkFar: '#4a4258', feature: '#fffaf0', rimWidth: 5, ui: { ...UI, card: 'rgba(40,36,60,.9)', accent: '#ff8a7a', gold: '#ffd98a' },
    grade: { contrast: 0.92, sat: 0.92, lift: [0.07, 0.055, 0.085], gamma: [1.12, 1.1, 1.06], gain: [1.06, 1.03, 0.98], vignette: 0.3, grain: 0.07, bloom: 0.45 },
    moods: { night: { sky: ['#2a2f5a', '#4a4f80', '#6a6aa0'], wall: '#3e4266' }, dusk: { sky: ['#6a5a90', '#c08aa8', '#f2b0a0', '#fbe0b8'] } },
  },
  documentary: {
    name: 'Documentary Neutral', desc: 'Natural neutral daylight, clean whites and restrained grade for instructional scenes.',
    ink: '#171c28', inkFar: '#3b4454', feature: '#fff9ee', rimWidth: 3.7,
    ui: { ...UI, accent: '#e98556', blueprint: '#8dc8df' },
    grade: { contrast: 1.02, sat: 0.94, lift: [0.018, 0.02, 0.023], gamma: [1.02, 1.02, 1.02], gain: [1.03, 1.04, 1.06], vignette: 0.24, grain: 0.025, bloom: 0.32 }, moods: {},
  },
  noir: {
    name: 'Monochrome Noir', desc: 'Near-monochrome strong chiaroscuro, narrow practical highlights and smoky silhouettes.',
    ink: '#080a0e', inkFar: '#20232b', feature: '#f5f5f0', rimWidth: 3.8,
    ui: { ...UI, accent: '#e7cf98', gold: '#f3f0e7', blueprint: '#dde7eb' },
    grade: { contrast: 1.28, sat: 0.07, lift: [0, 0, 0.005], gamma: [0.93, 0.94, 0.96], gain: [1.04, 1.05, 1.08], vignette: 0.77, grain: 0.08, bloom: 0.25 },
    moods: { day: { sky: ['#5b606b', '#acb1bb', '#dfdee1'] }, dusk: { sky: ['#0e111b', '#414651', '#8d8e93'] }, interiorWarm: { key: '#fff7db', rim: '#ece9e2', wall: '#34343c' } },
  },
  arctic: {
    name: 'Arctic Glass', desc: 'Cool blue-white environments, desaturated shadows and crystalline edges.',
    ink: '#091d2d', inkFar: '#24465b', feature: '#f5feff', rimWidth: 4.0,
    ui: { ...UI, accent: '#8cdbe8', gold: '#f2fcff', blueprint: '#9feaff' },
    grade: { contrast: 1.08, sat: 0.88, lift: [0.01, 0.04, 0.06], gamma: [0.99, 1.02, 1.11], gain: [0.94, 1.04, 1.14], vignette: 0.4, grain: 0.025, bloom: 0.55 },
    moods: { day: { sky: ['#5d8eb4', '#b3d9e9', '#f5fdff'], wall: '#6c899a', floor: '#577684', key: '#efffff', rim: '#b9f5ff' }, night: { sky: ['#09172d','#163c65','#376b91'], rim: '#a5ecff' } },
  },
  forest: {
    name: 'Emerald Canopy', desc: 'Rich woodland greens, warm dappled daylight and soft atmospheric depth.',
    ink: '#101d1b', inkFar: '#305345', feature: '#ecffdf', rimWidth: 4.0,
    ui: { ...UI, accent: '#a8df86', gold: '#f9e7a1', blueprint: '#a5e5cc' },
    grade: { contrast: 1.05, sat: 1.08, lift: [0, 0.02, 0.0], gamma: [0.98, 1.08, 1.0], gain: [1.0, 1.1, 0.9], vignette: 0.48, grain: 0.04, bloom: 0.58 },
    moods: { day: { sky: ['#507c79', '#a1cbb0', '#eedc9e'], grass: '#406746', key: '#fff0b8', rim: '#c4f3b2' }, dusk: { sky: ['#173c46','#5a836b','#d9b77d'], grass: '#254d3d', rim: '#c3ebb0' } },
  },
  retro: {
    name: 'Retro Print', desc: 'Ink-and-paper muted colours, grainy highlights and vintage contrast.',
    ink: '#231b24', inkFar: '#4d3d4a', feature: '#fff0d1', rimWidth: 3.5,
    ui: { ...UI, card: 'rgba(39,31,35,.9)', accent: '#ed7e5c', gold: '#f1d49c', blueprint: '#c6cfbb' },
    grade: { contrast: 1.11, sat: 0.77, lift: [0.06, 0.04, 0.012], gamma: [1.06, 1.04, 0.92], gain: [1.03, 0.95, 0.79], vignette: 0.5, grain: 0.11, bloom: 0.2 },
    moods: { day: { sky: ['#8994a0', '#dac6a9', '#efddbd'], wall: '#8b675d', floor: '#66574c' }, interiorWarm: { sky: ['#bc8068','#e4ad80','#f8d9ac'] } },
  },
  sunrise: {
    name: 'Rose Dawn', desc: 'Rose-pink sunrise, soft apricot light and delicate haze.',
    ink: '#211729', inkFar: '#55425c', feature: '#fff7f5', rimWidth: 4.2,
    ui: { ...UI, accent: '#e88a9c', gold: '#ffe1af', blueprint: '#d6bce3' },
    grade: { contrast: 0.97, sat: 1.06, lift: [0.052, 0.025, 0.045], gamma: [1.1, 1.03, 1.07], gain: [1.08, 0.98, 1.01], vignette: 0.33, grain: 0.034, bloom: 0.62 },
    moods: { day: { sky: ['#7c83b9','#dea8c1','#f5cfad','#ffecd8'], rim: '#ffddcf' }, dusk: { sky: ['#55508a','#ba86a5','#f3b9ac','#ffe4c3'], rim: '#ffe5cd' } },
  },
  tungsten: {
    name: 'Tungsten Studio', desc: 'Amber interior practicals, cinematic shadows and dark chocolate surfaces.',
    ink: '#160e12', inkFar: '#3b2530', feature: '#fff1d7', rimWidth: 4.5,
    ui: { ...UI, accent: '#f3b074', gold: '#ffe0a4', blueprint: '#eccfa4' },
    grade: { contrast: 1.1, sat: 1.06, lift: [0.025, 0.006, 0.0], gamma: [1.08, 0.99, 0.9], gain: [1.13, 0.97, 0.8], vignette: 0.58, grain: 0.06, bloom: 0.68 },
    moods: { interiorWarm: { sky: ['#2e2231','#83513e','#d99e62'], wall: '#513b37', floor: '#3a282b', practical: '#ffc977', rim: '#ffe1a0' }, dusk: { key: '#ffd69b' } },
  },

};
export const STYLE_IDS = Object.keys(STYLES);
