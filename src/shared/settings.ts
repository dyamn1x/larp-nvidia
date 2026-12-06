// Ported from crates/larp-game/src/settings.rs and crates/larp-hle/src/settings/file.rs

export type SettingKind = 'Bool' | 'U32' | 'I32' | 'F32';
export type SettingPage = 'Picture' | 'Untested';
export type SettingWhenType = 'Now' | 'Reset' | 'Start';

export interface SettingChoice {
  text: string;
  value: number;
}

export interface SettingDef {
  key: string;
  page: SettingPage;
  label: string;
  about: string;
  targetKind: 'Field' | 'OutputSize' | 'LayerOption';
  blockOffset?: number;
  fieldKind?: SettingKind;
  layerDefault?: string;
  choices: SettingChoice[];
  whenType: SettingWhenType;
  whenReason?: string;
  env?: string;
}

const SWITCH: SettingChoice[] = [
  { text: 'off', value: 0 },
  { text: 'on', value: 1 },
];

const QUALITY: SettingChoice[] = [
  { text: 'low', value: 0 },
  { text: 'medium', value: 1 },
  { text: 'high', value: 2 },
  { text: 'ultra', value: 3 },
];

function c(text: string, value: number): SettingChoice {
  return { text, value };
}

function size(width: number, height: number): number {
  return width * 65536 + height;
}

function untested(
  key: string,
  label: string,
  about: string,
  at: number,
  fieldKind: SettingKind,
  choices: SettingChoice[],
  whenType: SettingWhenType
): SettingDef {
  return {
    key,
    page: 'Untested',
    label,
    about,
    targetKind: 'Field',
    blockOffset: at,
    fieldKind,
    choices,
    whenType,
  };
}

export const SETTINGS: SettingDef[] = [
  {
    key: 'language',
    page: 'Picture',
    label: 'Language',
    about: 'Display language for the menu, performance overlay and advisor. Takes effect immediately.',
    targetKind: 'LayerOption',
    layerDefault: 'English',
    choices: [
      c('en', 0),
      c('de', 1),
      c('fr', 2),
      c('pl', 3),
      c('tr', 4),
      c('zh-CN', 5),
      c('zh-TW', 6),
      c('es', 7),
      c('pt-BR', 8),
    ],
    whenType: 'Now',
    env: 'LARP_LANGUAGE',
  },
  {
    key: 'resolution',
    page: 'Picture',
    label: 'Resolution',
    about: 'Output size the title renders at: its window, its back buffers and the targets sized from the output (the render size is a part of it).',
    targetKind: 'OutputSize',
    blockOffset: 0x654,
    choices: [
      c('3840x2160', size(3840, 2160)),
      c('2560x1440', size(2560, 1440)),
      c('1920x1080', size(1920, 1080)),
      c('1664x936', size(1664, 936)),
      c('1280x720', size(1280, 720)),
    ],
    whenType: 'Start',
    whenReason: 'the title makes its window and back buffers at this size once, at start',
    env: 'LARP_RESOLUTION',
  },
  {
    key: 'frame_rate',
    page: 'Picture',
    label: 'Frame-rate cap',
    about: 'Frames a second the title aims for: the frame interval it asks for and the least step of its game clock.',
    targetKind: 'Field',
    blockOffset: 0x660,
    fieldKind: 'U32',
    choices: [c('30', 30), c('40', 40), c('60', 60)],
    whenType: 'Now',
    env: 'LARP_FRAME_RATE',
  },
  {
    key: 'upscaler',
    page: 'Picture',
    label: 'Upscaler',
    about: "What upscales the picture: NVIDIA DLSS, or AMD FSR (FSR 4 on the AMD cards that have it, else FSR 3.1), in place of the title's own, which renders at two thirds of the output size (off).",
    targetKind: 'LayerOption',
    layerDefault: 'DLSS where the card has it, else FSR',
    choices: [c('off', 0), c('dlss', 1), c('fsr', 2)],
    whenType: 'Reset',
    env: 'LARP_UPSCALER',
  },
  {
    key: 'upscaler_mode',
    page: 'Picture',
    label: 'Upscaler mode',
    about: "Render size while DLSS or FSR upscales, each side as a part of the output's: quality 0.667, balanced 0.58, performance 0.5, ultra performance 0.333, to the nearest multiple of 16 pixels.",
    targetKind: 'LayerOption',
    layerDefault: 'performance',
    choices: [
      c('quality', 2 / 3),
      c('balanced', 0.58),
      c('performance', 0.5),
      c('ultra performance', 1 / 3),
    ],
    whenType: 'Reset',
    env: 'LARP_UPSCALER_SCALE',
  },
  {
    key: 'upscaler_sharpening',
    page: 'Picture',
    label: 'Upscaler sharpening',
    about: "Sharpening of the upscaled picture: FSR's own under FSR, NVIDIA Image Scaling's under DLSS, none with the title's own upscaler. The title's own sharpening never runs with an upscaler.",
    targetKind: 'LayerOption',
    layerDefault: 'off',
    choices: [
      c('off', 0),
      c('0.1', 0.1),
      c('0.2', 0.2),
      c('0.3', 0.3),
      c('0.4', 0.4),
      c('0.5', 0.5),
      c('0.6', 0.6),
      c('0.7', 0.7),
      c('0.8', 0.8),
      c('0.9', 0.9),
      c('1', 1.0),
    ],
    whenType: 'Now',
    env: 'LARP_SHARPENING',
  },
  {
    key: 'exposure',
    page: 'Picture',
    label: 'Exposure (EV)',
    about: 'Live brightness offset in EV for the finished picture (-2.0 to +2.0 EV). Works immediately without restarting.',
    targetKind: 'LayerOption',
    layerDefault: '0.0 EV',
    choices: [
      c('-2.0', -2.0),
      c('-1.5', -1.5),
      c('-1.0', -1.0),
      c('-0.75', -0.75),
      c('-0.5', -0.5),
      c('-0.25', -0.25),
      c('0.0', 0.0),
      c('+0.25', 0.25),
      c('+0.5', 0.5),
      c('+0.75', 0.75),
      c('+1.0', 1.0),
      c('+1.5', 1.5),
      c('+2.0', 2.0),
    ],
    whenType: 'Now',
    env: 'LARP_EXPOSURE',
  },
  {
    key: 'borderless',
    page: 'Picture',
    label: 'Borderless fullscreen',
    about: 'The window as a borderless one over its whole monitor (on), or a window with its frame (off). Alt+Enter switches too.',
    targetKind: 'LayerOption',
    layerDefault: 'as the window is (Alt+Enter switches)',
    choices: SWITCH,
    whenType: 'Now',
    env: 'LARP_BORDERLESS',
  },
  {
    key: 'frame_generation',
    page: 'Picture',
    label: 'Frame generation',
    about: "Pictures generated between the title's frames: one, two or three to each (2x to 4x; FSR makes one). Needs DLSS or FSR upscaling.",
    targetKind: 'LayerOption',
    layerDefault: 'off',
    choices: [c('off', 0), c('2x', 1), c('3x', 2), c('4x', 3)],
    whenType: 'Now',
    env: 'LARP_FRAME_GENERATION',
  },
  {
    key: 'frame_generator',
    page: 'Picture',
    label: 'Frame generator',
    about: "What generates the pictures between the title's frames: NVIDIA DLSS frame generation, AMD FSR's, or MVFG, the layer's own (any card, up to 4x). Each works with either upscaler.",
    targetKind: 'LayerOption',
    layerDefault: 'DLSS where the card has it, else FSR',
    choices: [c('dlss', 1), c('fsr', 2), c('mvfg', 3)],
    whenType: 'Now',
    env: 'LARP_FRAME_GENERATOR',
  },
  {
    key: 'reflex',
    page: 'Picture',
    label: 'NVIDIA Reflex',
    about: 'The driver starts each frame\'s game tick as late as the card can take the frame, so what the pad does shows sooner. Boost also holds the card at its highest clock. NVIDIA cards.',
    targetKind: 'LayerOption',
    layerDefault: 'on',
    choices: [c('off', 0), c('on', 1), c('boost', 2)],
    whenType: 'Now',
    env: 'LARP_REFLEX',
  },
  {
    key: 'texture_detail',
    page: 'Picture',
    label: 'Texture detail',
    about: "Streamed textures one or two levels coarser than the title asks for, at every distance: each level down takes about three quarters off the nearest textures' memory on the card. For a card whose memory fills (the VRAM row of the panel, F9).",
    targetKind: 'LayerOption',
    layerDefault: 'full',
    choices: [c('full', 0), c('1 level down', 1), c('2 levels down', 2)],
    whenType: 'Now',
    env: 'LARP_TEXTURE_DETAIL',
  },
  {
    key: 'nvapi_cvv',
    page: 'Picture',
    label: 'NVAPI CPU-Visible VRAM (CVV)',
    about: 'Opt-in NVIDIA NVAPI CPU-visible VRAM for NVIDIA GPUs with Resizable BAR / expanded BAR1 (> 256 MiB) when D3D12 GPU_UPLOAD is unavailable (e.g. RTX 20 Turing or Windows 10 / pre-24H2 RTX 30/40/50). Off by default; takes effect on next start.',
    targetKind: 'LayerOption',
    layerDefault: 'off',
    choices: SWITCH,
    whenType: 'Start',
    whenReason: 'host GPU upload buffers are chosen once at device startup',
    env: 'LARP_CVV',
  },
  {
    key: 'first_person',
    page: 'Picture',
    label: 'First-person view',
    about: "The view from the character's eyes, on foot and driving (the title has it, no control of its reaches it). F7 switches it too. Game build 1.0.2.1 only.",
    targetKind: 'LayerOption',
    layerDefault: 'off',
    choices: SWITCH,
    whenType: 'Now',
    env: 'LARP_FIRST_PERSON',
  },
  {
    key: 'darner_mouse',
    page: 'Picture',
    label: 'Mouse and keyboard (Darner)',
    about: "Keys come from bindings.ini (Darner's format); click into the window to capture the mouse, F6 lets it go. The mouse turns the camera 1:1 when darner_mouse = on in options.ini (or the launcher) at the start; switched on here only, it turns the right stick.",
    targetKind: 'LayerOption',
    layerDefault: 'off',
    choices: SWITCH,
    whenType: 'Now',
    env: 'LARP_MNK',
  },
  {
    key: 'scaling_mode',
    page: 'Picture',
    label: "Render scale (title's)",
    about: "The title's own render size as a part of the output size; while DLSS or FSR upscales its size is used instead.",
    targetKind: 'Field',
    blockOffset: 0x594,
    fieldKind: 'I32',
    choices: [
      c('1/1', 0),
      c('1/2', 1),
      c('2/3', 2),
      c('3/4', 3),
      c('4/5', 4),
      c('5/6', 5),
      c('7/8', 6),
      c('9/10', 7),
      c('11/12', 8),
      c('14/15', 9),
      c('29/30', 10),
    ],
    whenType: 'Reset',
  },
  {
    key: 'taa',
    page: 'Picture',
    label: 'Temporal anti-aliasing',
    about: "The title's temporal anti-aliasing: 0 turns it off, above 0 on (1 is the title's default).",
    targetKind: 'Field',
    blockOffset: 0x4cc,
    fieldKind: 'I32',
    choices: [c('0', 0), c('1', 1), c('2', 2)],
    whenType: 'Reset',
  },
  {
    key: 'motion_blur',
    page: 'Picture',
    label: 'Motion blur',
    about: "The title's motion blur.",
    targetKind: 'Field',
    blockOffset: 0x56c,
    fieldKind: 'Bool',
    choices: SWITCH,
    whenType: 'Reset',
  },
  {
    key: 'motion_blur_limit',
    page: 'Picture',
    label: 'Motion blur limit',
    about: "Longest blur, the limit of the motion blur's length (the title's default is 16).",
    targetKind: 'Field',
    blockOffset: 0x570,
    fieldKind: 'F32',
    choices: [c('4', 4), c('8', 8), c('12', 12), c('16', 16), c('24', 24), c('32', 32)],
    whenType: 'Now',
  },
  {
    key: 'motion_blur_scale',
    page: 'Picture',
    label: 'Motion blur scale',
    about: "Strength of the motion blur, a factor on its length (the title's default is 1).",
    targetKind: 'Field',
    blockOffset: 0x574,
    fieldKind: 'F32',
    choices: [c('0.25', 0.25), c('0.5', 0.5), c('0.75', 0.75), c('1', 1.0), c('1.5', 1.5), c('2', 2.0)],
    whenType: 'Now',
  },
  {
    key: 'gamma',
    page: 'Picture',
    label: 'Gamma',
    about: "The picture's gamma, 2.4 at the title's default of 15 (gamma x 0.0533 + 1.6).",
    targetKind: 'Field',
    blockOffset: 0x490,
    fieldKind: 'U32',
    choices: Array.from({ length: 31 }, (_, i) => c(String(i), i)),
    whenType: 'Now',
  },
  {
    key: 'sync_interval',
    page: 'Picture',
    label: 'Sync interval',
    about: 'Display refreshes a frame; it sets the frame rate only while the frame-rate cap is 0.',
    targetKind: 'Field',
    blockOffset: 0x664,
    fieldKind: 'U32',
    choices: [c('1', 1), c('2', 2), c('3', 3), c('4', 4)],
    whenType: 'Reset',
  },
  untested('desired_fps', 'Desired frame rate', 'A frame rate the title keeps beside the cap; no reader of it was found.', 0x49c, 'U32', [c('30', 30), c('40', 40), c('60', 60)], 'Now'),
  untested('directional_shadow_quality', 'Sun shadow quality', "Quality of the sun's shadows.", 0x4a0, 'I32', QUALITY, 'Reset'),
  untested('global_illumination_quality', 'Global illumination quality', 'Quality of the global illumination.', 0x4a8, 'I32', QUALITY, 'Reset'),
  untested('graphics_quality_preset', 'Graphics quality preset', "The title's graphics preset number; no reader of it was found.", 0x4ac, 'F32', [c('0', 0), c('1', 1), c('2', 2), c('3', 3)], 'Now'),
  untested('lighting_quality', 'Lighting quality', 'Quality of the lighting.', 0x4b4, 'I32', QUALITY, 'Now'),
  untested('local_shadow_quality', 'Local shadow quality', 'Quality of the shadows of local lights.', 0x4b8, 'I32', QUALITY, 'Reset'),
  untested('mirror_quality', 'Mirror quality', 'Quality of mirror reflections.', 0x4bc, 'I32', QUALITY, 'Reset'),
  untested('particle_quality', 'Particle quality', 'Quality of particles.', 0x4c0, 'I32', QUALITY, 'Now'),
  untested('reflection_quality', 'Reflection quality', 'Quality of reflections.', 0x4c4, 'I32', QUALITY, 'Reset'),
  untested('subsurface_scatter_quality', 'Subsurface scattering', 'Quality of subsurface scattering (skin and the like).', 0x4c8, 'I32', QUALITY, 'Reset'),
  untested('tessellation', 'Tessellation', 'Tessellation level.', 0x4d0, 'I32', QUALITY, 'Now'),
  untested('texture_quality', 'Texture quality', 'Texture quality; no reader of it was found.', 0x4d4, 'I32', QUALITY, 'Now'),
  untested('volumetrics_quality', 'Volumetrics quality', 'Quality of volumetric effects (fog, light shafts).', 0x4d8, 'I32', QUALITY, 'Now'),
  untested('water_quality', 'Water quality', 'Quality of water.', 0x4dc, 'I32', QUALITY, 'Now'),
  untested('async_compute_enabled', 'Asynchronous compute', 'Lets the title run work on its asynchronous compute queue.', 0x4f0, 'Bool', SWITCH, 'Now'),
  untested('alpha_transmission', 'Light through thin surfaces', 'Quality of light through thin surfaces (leaves, cloth).', 0x4f4, 'I32', QUALITY, 'Now'),
  untested('bvh_quality', 'Ray-tracing structure quality', 'Quality of the ray-tracing structures.', 0x4f8, 'I32', QUALITY, 'Now'),
  untested('damage_models_enabled', 'Damage models', 'Damage models of vehicles and objects.', 0x4fc, 'Bool', SWITCH, 'Now'),
  untested('decal_quality', 'Decal quality', 'Quality of decals.', 0x500, 'I32', QUALITY, 'Now'),
  untested('decoration_resolution_shift', 'Decoration texture shift', 'Resolution of decoration textures, as a power-of-two shift down.', 0x504, 'I32', [c('0', 0), c('1', 1), c('2', 2), c('3', 3)], 'Reset'),
  untested('deepsurface_quality', 'Deep surface quality', 'Quality of deep surfaces (snow, mud, sand that deforms).', 0x508, 'I32', QUALITY, 'Reset'),
  untested('directional_screen_space_shadow_quality', 'Sun screen-space shadows', "Quality of the sun's screen-space shadows.", 0x50c, 'F32', [c('0', 0), c('1', 1), c('2', 2), c('3', 3)], 'Now'),
  untested('fur_display_quality', 'Fur display quality', 'Quality of fur.', 0x514, 'I32', QUALITY, 'Now'),
  untested('grass_lod', 'Grass detail distance', 'Distance scale of grass detail.', 0x518, 'F32', [c('0.25', 0.25), c('0.5', 0.5), c('0.75', 0.75), c('1', 1), c('1.5', 1.5), c('2', 2), c('4', 4)], 'Now'),
  untested('hair_gpu_memory_budget', 'Hair memory budget', 'Memory budget of hair on the card.', 0x51c, 'I32', QUALITY, 'Now'),
  untested('hair_simulation_quality', 'Hair simulation quality', 'Quality of the hair simulation.', 0x520, 'I32', QUALITY, 'Now'),
  untested('lod_scale', 'Object detail distance', 'Distance scale of object detail.', 0x524, 'F32', [c('0.25', 0.25), c('0.5', 0.5), c('0.75', 0.75), c('1', 1), c('1.5', 1.5), c('2', 2), c('4', 4)], 'Now'),
  untested('tex_lod_scale_global', 'Texture distance, all', 'Texture detail distance scale, all textures.', 0x528, 'F32', [c('0.25', 0.25), c('0.5', 0.5), c('0.75', 0.75), c('1', 1), c('1.5', 1.5), c('2', 2), c('4', 4)], 'Now'),
  untested('tex_lod_scale_mat_high', 'Texture distance, high mat.', 'Texture detail distance scale, high-detail materials.', 0x52c, 'F32', [c('0.0625', 0.0625), c('0.125', 0.125), c('0.1875', 0.1875), c('0.25', 0.25), c('0.375', 0.375), c('0.5', 0.5), c('1', 1)], 'Now'),
  untested('tex_lod_scale_mat_med', 'Texture distance, medium mat.', 'Texture detail distance scale, medium-detail materials.', 0x530, 'F32', [c('0.125', 0.125), c('0.25', 0.25), c('0.375', 0.375), c('0.5', 0.5), c('0.75', 0.75), c('1', 1), c('2', 2)], 'Now'),
  untested('tex_lod_scale_mat_low', 'Texture distance, low mat.', 'Texture detail distance scale, low-detail materials.', 0x534, 'F32', [c('0.25', 0.25), c('0.5', 0.5), c('0.75', 0.75), c('1', 1), c('1.5', 1.5), c('2', 2), c('4', 4)], 'Now'),
  untested('tex_lod_scale_buildings', 'Texture distance, buildings', 'Texture detail distance scale, buildings.', 0x538, 'F32', [c('0.25', 0.25), c('0.5', 0.5), c('0.75', 0.75), c('1', 1), c('1.5', 1.5), c('2', 2), c('4', 4)], 'Now'),
  untested('tex_lod_scale_objects', 'Texture distance, objects', 'Texture detail distance scale, objects.', 0x53c, 'F32', [c('0.25', 0.25), c('0.5', 0.5), c('0.75', 0.75), c('1', 1), c('1.5', 1.5), c('2', 2), c('4', 4)], 'Now'),
  untested('tex_lod_scale_hd', 'Texture distance, HD models', 'Texture detail distance scale, high-detail models.', 0x540, 'F32', [c('0.25', 0.25), c('0.5', 0.5), c('0.75', 0.75), c('1', 1), c('1.5', 1.5), c('2', 2), c('4', 4)], 'Now'),
  untested('tex_lod_scale_orphan_hd', 'Texture distance, lone HD', 'Texture detail distance scale, high-detail models without a parent.', 0x544, 'F32', [c('0.25', 0.25), c('0.5', 0.5), c('0.75', 0.75), c('1', 1), c('1.5', 1.5), c('2', 2), c('4', 4)], 'Now'),
  untested('tex_lod_scale_lod', 'Texture distance, distant', 'Texture detail distance scale, distant models.', 0x548, 'F32', [c('0.5', 0.5), c('1', 1), c('1.5', 1.5), c('2', 2), c('3', 3), c('4', 4), c('8', 8)], 'Now'),
  untested('tex_lod_scale_slod1', 'Texture distance, far 1', 'Texture detail distance scale, far models, level 1.', 0x54c, 'F32', [c('1', 1), c('2', 2), c('3', 3), c('4', 4), c('6', 6), c('8', 8), c('16', 16)], 'Now'),
  untested('tex_lod_scale_slod2', 'Texture distance, far 2', 'Texture detail distance scale, far models, level 2.', 0x550, 'F32', [c('2', 2), c('4', 4), c('6', 6), c('8', 8), c('12', 12), c('16', 16), c('32', 32)], 'Now'),
  untested('tex_lod_scale_slod3', 'Texture distance, far 3', 'Texture detail distance scale, far models, level 3.', 0x554, 'F32', [c('4', 4), c('8', 8), c('12', 12), c('16', 16), c('24', 24), c('32', 32), c('64', 64)], 'Now'),
  untested('tex_lod_scale_slod4', 'Texture distance, far 4', 'Texture detail distance scale, far models, level 4.', 0x558, 'F32', [c('8', 8), c('16', 16), c('24', 24), c('32', 32), c('48', 48), c('64', 64), c('128', 128)], 'Now'),
  untested('small_cull_threshold', 'Small object cull size', 'Size under which small objects are not drawn.', 0x55c, 'F32', [c('0', 0), c('0.5', 0.5), c('1', 1), c('2', 2), c('4', 4)], 'Now'),
  untested('max_tex_upgrades_per_frame', 'Texture upgrades a frame', 'Texture detail upgrades the streamer makes a frame at most.', 0x560, 'I32', [c('1', 1), c('2', 2), c('5', 5), c('10', 10), c('20', 20), c('40', 40)], 'Now'),
  untested('texture_streaming_quality', 'Texture streaming quality', 'Quality of texture streaming.', 0x564, 'I32', QUALITY, 'Now'),
  untested('lens_flares_screen_res_div_exponent', 'Lens flare resolution shift', 'Resolution of lens flares, as a power-of-two division of the screen.', 0x568, 'I32', [c('0', 0), c('1', 1), c('2', 2), c('3', 3), c('4', 4)], 'Now'),
  untested('ped_max_texture_quality', 'People texture limit', 'Highest texture quality of people.', 0x57c, 'I32', QUALITY, 'Now'),
  untested('ped_prop_max_texture_quality', 'People props texture limit', "Highest texture quality of people's props.", 0x580, 'I32', QUALITY, 'Now'),
  untested('pom_quality', 'Parallax occlusion quality', 'Quality of parallax occlusion mapping.', 0x584, 'I32', QUALITY, 'Now'),
  untested('rt_directional_shadows', 'Ray-traced sun shadows', 'Ray-traced shadows of the sun.', 0x588, 'I32', QUALITY, 'Now'),
  untested('rt_local_shadows', 'Ray-traced local shadows', 'Ray-traced shadows of local lights.', 0x58c, 'I32', QUALITY, 'Now'),
  untested('rt_lod_light_shadows', 'Ray-traced distant lights', 'Ray-traced shadows of distant lights.', 0x590, 'Bool', SWITCH, 'Now'),
  untested('rt_dynamic_shadows', 'Ray-traced moving shadows', 'Ray-traced shadows of moving objects.', 0x591, 'Bool', SWITCH, 'Now'),
  untested('shadow_alpha_shadow_quality', 'See-through shadow quality', 'Quality of shadows of see-through surfaces.', 0x59c, 'I32', QUALITY, 'Now'),
  untested('shadow_alpha_tinted_shadows', 'Tinted see-through shadows', 'Tinted shadows of see-through surfaces.', 0x5a0, 'Bool', SWITCH, 'Now'),
  untested('shadow_grass_shadows', 'Grass shadows', 'Quality of grass shadows.', 0x5a4, 'I32', QUALITY, 'Now'),
  untested('shadow_long_shadows', 'Long shadows', 'Long shadows.', 0x5a8, 'Bool', SWITCH, 'Now'),
  untested('shadow_particle_shadows', 'Particle shadows', 'Shadows of particles.', 0x5a9, 'Bool', SWITCH, 'Now'),
  untested('shadow_soft_shadows', 'Soft shadows', 'Soft shadows.', 0x5ac, 'I32', QUALITY, 'Reset'),
  untested('sharpen_intensity', 'Sharpening strength (adv.)', 'A second sharpening strength, of the advanced part; no reader of it was found.', 0x5b4, 'F32', [c('0', 0), c('0.25', 0.25), c('0.5', 0.5), c('0.75', 0.75), c('1', 1), c('1.25', 1.25), c('1.5', 1.5), c('2', 2)], 'Now'),
  untested('ssro_sample_count', 'Screen-space samples', 'Samples of the screen-space reflection and occlusion.', 0x5b8, 'I32', [c('1', 1), c('2', 2), c('4', 4), c('8', 8)], 'Now'),
  untested('transfer_queues_enabled', 'Transfer queues', 'Lets the title use its transfer queues.', 0x5c4, 'Bool', SWITCH, 'Now'),
  untested('tree_quality', 'Tree quality', 'Quality of trees.', 0x5c8, 'I32', QUALITY, 'Now'),
  untested('tree_tessellation_enabled', 'Tree tessellation', 'Tessellation of trees.', 0x5cc, 'Bool', SWITCH, 'Now'),
  untested('imposter_quality', 'Imposter quality', 'Quality of imposters (flat stand-ins for distant objects).', 0x5d0, 'I32', QUALITY, 'Now'),
  untested('vehicle_lod_bias', 'Vehicle detail bias', 'Detail bias of vehicles.', 0x5d4, 'F32', [c('-1', -1), c('-0.5', -0.5), c('0', 0), c('0.5', 0.5), c('1', 1)], 'Now'),
  untested('vehicle_max_texture_quality', 'Vehicle texture limit', 'Highest texture quality of vehicles.', 0x5d8, 'I32', QUALITY, 'Now'),
  untested('vehicle_hd_count', 'High-detail vehicles', 'Vehicles in high detail at once.', 0x5dc, 'I32', [c('0', 0), c('1', 1), c('2', 2), c('3', 3), c('4', 4), c('6', 6), c('8', 8)], 'Now'),
  untested('volumetrics_lighting_quality', 'Volumetric lighting quality', 'Quality of the lighting of volumetric effects.', 0x5e0, 'I32', QUALITY, 'Reset'),
  untested('volumetrics_raymarch_resolution_unclamped', 'Volumetric full resolution', 'Ray marching of volumetric effects at an unclamped resolution.', 0x5e8, 'Bool', SWITCH, 'Reset'),
  untested('water_lighting_quality', 'Water lighting quality', 'Quality of the lighting of water.', 0x5ec, 'I32', QUALITY, 'Reset'),
  untested('water_reflection_res_x', 'Water reflection width', 'Width of the water reflection.', 0x5f0, 'I32', [c('256', 256), c('512', 512), c('1024', 1024), c('2048', 2048)], 'Now'),
  untested('water_reflection_res_y', 'Water reflection height', 'Height of the water reflection.', 0x5f4, 'I32', [c('128', 128), c('256', 256), c('512', 512), c('1024', 1024)], 'Now'),
  untested('water_reflection_ssr', 'Water screen-space reflection', 'Screen-space reflections on water.', 0x5f8, 'Bool', SWITCH, 'Now'),
  untested('water_simulation_quality', 'Water simulation quality', 'Quality of the water simulation.', 0x604, 'I32', QUALITY, 'Reset'),
  untested('water_surface_wave_sim_quality', 'Water wave simulation', 'Quality of the water surface wave simulation.', 0x608, 'I32', QUALITY, 'Now'),
  untested('water_tessellation_quality', 'Water tessellation', 'Tessellation of water.', 0x60c, 'I32', QUALITY, 'Now'),
  untested('weapon_max_texture_quality', 'Weapon texture limit', 'Highest texture quality of weapons.', 0x610, 'I32', QUALITY, 'Now'),
  untested('world_height_shadow_quality', 'Height-map shadow quality', 'Quality of the world height-map shadows.', 0x614, 'F32', [c('0', 0), c('1', 1), c('2', 2), c('3', 3)], 'Now'),
  untested('map_msaa', 'Map multisampling', 'Multisampling of the map.', 0x618, 'Bool', SWITCH, 'Now'),
  untested('vrs_enabled', 'Variable-rate shading', 'Variable-rate shading.', 0x619, 'Bool', SWITCH, 'Now'),
  untested('timecycle_quality', 'Time-of-day quality', 'Quality of the time-of-day effects.', 0x61c, 'I32', QUALITY, 'Now'),
  untested('manual_mip_bias', 'Texture level bias', 'Texture level bias added by hand (below 0 sharper, above 0 blurrier).', 0x620, 'F32', [c('-2', -2), c('-1', -1), c('-0.5', -0.5), c('0', 0), c('0.5', 0.5), c('1', 1)], 'Now'),
];

export interface ParsedIniWarning {
  line: number;
  message: string;
}

export interface ParsedOptionsIni {
  values: Record<string, string>;
  warnings: ParsedIniWarning[];
}

export function formatSettingValuesSummary(s: SettingDef): string {
  const nums = s.choices.map((ch) => {
    const n = Number.parseInt(ch.text, 10);
    return !Number.isNaN(n) && String(n) === ch.text && n === ch.value ? n : null;
  });
  const consecutive =
    nums.length > 4 &&
    nums.every((n): n is number => n !== null) &&
    nums.every((n, idx) => idx === 0 || n === (nums[idx - 1] ?? 0) + 1);
  if (consecutive) {
    return `default, ${s.choices[0].text} to ${s.choices[s.choices.length - 1].text}`;
  }
  return ['default', ...s.choices.map((ch) => ch.text)].join(', ');
}

export function formatWhenEnglish(s: SettingDef): string {
  if (s.whenType === 'Now') return 'Takes effect at once.';
  if (s.whenType === 'Reset') return "Takes effect at once: the title makes its renderer's resources again.";
  return `Takes effect at the next start (${s.whenReason ?? ''}).`;
}

export function generateDefaultOptionsIni(): string {
  const out: string[] = [
    "; The compatibility layer's settings for this title: the title's graphics settings, which the",
    "; console build has no menu for, and the layer's own options.",
    ';',
    "; `default` leaves the title's own value (the layer's, for one of the layer's options): with every key at",
    '; default this file changes nothing. The menu over the game (F10) shows the same options and writes',
    '; each change here at once, keeping these comments. An environment variable that sets the same thing',
    '; (each option\'s comment names it) wins over this file. Unknown keys and values not listed are',
    '; reported in the log and ignored.',
  ];

  for (const page of ['Picture', 'Untested'] as const) {
    out.push('');
    if (page === 'Picture') {
      out.push("; Settings whose effect was read in the title's code.");
      out.push('[picture]');
    } else {
      out.push('; Untested: settings the title reads whose effect on this host is not known. Quality levels:');
      out.push('; low, medium, high, ultra.');
      out.push('[untested]');
    }
    for (const s of SETTINGS.filter((item) => item.page === page)) {
      out.push('');
      out.push(`; ${s.label}. ${s.about}`);
      let tail = `Values: ${formatSettingValuesSummary(s)}. ${formatWhenEnglish(s)}`;
      if (s.env) {
        tail += ` ${s.env} wins over it.`;
      }
      out.push(`; ${tail}`);
      out.push(`${s.key} = default`);
    }
  }
  out.push('');
  return out.join('\n');
}

function parseEntry(line: string): [string, string] | null {
  const t = line.trim();
  if (!t || t.startsWith(';') || t.startsWith('#') || t.startsWith('[')) {
    return null;
  }
  const eq = t.indexOf('=');
  if (eq === -1) return null;
  const key = t.slice(0, eq).trim();
  const rawVal = t.slice(eq + 1);
  const commentIdx = rawVal.search(/[;#]/);
  const val = (commentIdx === -1 ? rawVal : rawVal.slice(0, commentIdx)).trim();
  return [key, val];
}

export function parseOptionsIni(text: string): ParsedOptionsIni {
  const values: Record<string, string> = {};
  const warnings: ParsedIniWarning[] = [];
  const byKey = new Map(SETTINGS.map((s) => [s.key, s]));

  const lines = text.split(/\r?\n/);
  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    const t = line.trim();
    const isPlain = !t || t.startsWith(';') || t.startsWith('#') || (t.startsWith('[') && t.endsWith(']'));
    const entry = parseEntry(line);
    if (!isPlain && !entry) {
      warnings.push({ line: lineNum, message: 'Stray line (not a section, comment, or key = value)' });
      return;
    }
    if (!entry) return;
    const [key, val] = entry;
    const def = byKey.get(key);
    if (!def) {
      warnings.push({ line: lineNum, message: `Unknown setting key "${key}" (ignored)` });
      return;
    }
    if (val !== 'default' && !def.choices.some((ch) => ch.text === val)) {
      warnings.push({
        line: lineNum,
        message: `Unsupported value "${val}" for "${key}" (expected: ${formatSettingValuesSummary(def)})`,
      });
      return;
    }
    values[key] = val;
  });

  return { values, warnings };
}

export function applyValuesToOptionsIni(baseText: string, values: Record<string, string>): string {
  const lines = (baseText.trim() ? baseText : generateDefaultOptionsIni()).split(/\r?\n/);
  const byKey = new Map(SETTINGS.map((s) => [s.key, s]));

  for (const [key, val] of Object.entries(values)) {
    const def = byKey.get(key);
    if (!def) continue;
    const formatted = `${key} = ${val}`;
    let lastIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      const e = parseEntry(lines[i]);
      if (e && e[0] === key) lastIdx = i;
    }
    if (lastIdx !== -1) {
      lines[lastIdx] = formatted;
      continue;
    }
    const header = def.page === 'Picture' ? '[picture]' : '[untested]';
    const headerIdx = lines.findIndex((l) => l.trim() === header);
    if (headerIdx !== -1) {
      let endIdx = lines.length;
      for (let i = headerIdx + 1; i < lines.length; i++) {
        if (lines[i].trim().startsWith('[')) {
          endIdx = i;
          break;
        }
      }
      let insertAfter = headerIdx;
      for (let i = endIdx - 1; i > headerIdx; i--) {
        if (parseEntry(lines[i])) {
          insertAfter = i;
          break;
        }
      }
      lines.splice(insertAfter + 1, 0, formatted);
    } else {
      lines.push('', header, formatted);
    }
  }
  return lines.join('\n').replace(/\n*$/, '\n');
}

export interface ControlsConfig {
  sensitivity: string;
  invert_y: string;
  wheel_invert: string;
  vehicle_auto_center: string;
  move_up: string;
  move_down: string;
  move_left: string;
  move_right: string;
  sprint: string;
  confirm: string;
  jump: string;
  reload: string;
  cancel: string;
  enter_vehicle: string;
  interact: string;
  weapon_wheel: string;
  cover: string;
  crouch: string;
  look_behind: string;
  view: string;
  menu: string;
  pause: string;
  map: string;
  aim_key: string;
  shoot_key: string;
  dpad_up: string;
  dpad_down: string;
  dpad_left: string;
  dpad_right: string;
}

export const DEFAULT_CONTROLS: ControlsConfig = {
  sensitivity: '1.0',
  invert_y: '0',
  wheel_invert: '0',
  vehicle_auto_center: '1',
  move_up: 'W',
  move_down: 'S',
  move_left: 'A',
  move_right: 'D',
  sprint: 'SHIFT',
  confirm: 'ENTER',
  jump: 'SPACE',
  reload: 'R',
  cancel: 'BACKSPACE',
  enter_vehicle: 'F',
  interact: 'E',
  weapon_wheel: 'TAB',
  cover: 'Q',
  crouch: 'CTRL',
  look_behind: 'C',
  view: 'V',
  menu: 'ESC',
  pause: 'P',
  map: 'M',
  aim_key: 'Z',
  shoot_key: 'X',
  dpad_up: 'UP',
  dpad_down: 'DOWN',
  dpad_left: 'LEFT',
  dpad_right: 'RIGHT',
};

export function generateControlsIni(cfg: ControlsConfig): string {
  return `; Custom Mouse & Keyboard configuration for Enhanced larp.exe
; Save into your main Larp\\ folder (next to options.ini) as: controls.ini

sensitivity = ${cfg.sensitivity}
invert_y = ${cfg.invert_y}
wheel_invert = ${cfg.wheel_invert}
vehicle_auto_center = ${cfg.vehicle_auto_center}

; Movement (Left Stick)
move_up = ${cfg.move_up}
move_down = ${cfg.move_down}
move_left = ${cfg.move_left}
move_right = ${cfg.move_right}

; Actions
sprint = ${cfg.sprint}
confirm = ${cfg.confirm}
jump = ${cfg.jump}
reload = ${cfg.reload}
cancel = ${cfg.cancel}
enter_vehicle = ${cfg.enter_vehicle}
interact = ${cfg.interact}
weapon_wheel = ${cfg.weapon_wheel}
cover = ${cfg.cover}
crouch = ${cfg.crouch}
look_behind = ${cfg.look_behind}
view = ${cfg.view}
menu = ${cfg.menu}
pause = ${cfg.pause}
map = ${cfg.map}

; Keyboard trigger fallbacks (Mouse LMB = shoot/gas, RMB = aim/brake are always active when mouse is captured)
aim_key = ${cfg.aim_key}
shoot_key = ${cfg.shoot_key}

; D-Pad
dpad_up = ${cfg.dpad_up}
dpad_down = ${cfg.dpad_down}
dpad_left = ${cfg.dpad_left}
dpad_right = ${cfg.dpad_right}
`;
}
