// Presets visuales del panel IA. Los prompts van en inglés y SIN texto:
// la frase, la firma y las etiquetas se dibujan después en canvas para que
// la ortografía en español salga perfecta.
export const IMAGE_FORMATS = {
  '1:1': { id: '1:1', label: 'Post cuadrado 1:1', width: 1080, height: 1080 },
  '4:5': { id: '4:5', label: 'Post vertical 4:5', width: 1080, height: 1350 },
  '9:16': { id: '9:16', label: 'Reel / historia 9:16', width: 1080, height: 1920 },
}

export const IMAGE_PRESETS = {
  'dalemaick-luna': {
    id: 'dalemaick-luna',
    label: 'Dalemaick y Luna',
    description: 'Cómic al atardecer: joven con hoodie negro y su hurona, frase manuscrita y firma.',
    textStyle: 'sunset-handwritten',
    prompt: [
      '2D comic book illustration, hand-drawn anime poster art, NOT a photograph, NOT photorealistic,',
      'warm sunset over a coastal city and bay,',
      'a young Latino man with a short beard wearing a black beanie, oversized black hoodie,',
      'baggy black cargo pants and black-and-white high-top sneakers, sitting on large rocks',
      'in the lower-left half of the composition, wide shot, full body visible, his head at',
      'vertical center height with vast sunset sky above him, looking up with a calm hopeful expression,',
      'a cute domestic ferret with cream face and brown mask markings sitting prominently',
      'in his lap against his chest in the foreground, clearly visible, looking up at the sky,',
      'a bare tree branch framing the far left edge,',
      'orange and pink cloudy sky, glowing sun low on the right horizon, distant mountains,',
      'small birds in the distance, rich ink lineart, cel shading with painterly gradients,',
      'cinematic warm rim light, highly detailed clothing folds and rock texture.',
      'IMPORTANT COMPOSITION: keep the entire upper-right third of the sky clean, smooth and',
      'empty with no characters or objects there, reserved for handwritten text added later.',
      'No text, no letters, no words, no signature, no watermark, no logo.',
    ].join(' '),
  },
  'calavera-acuarela': {
    id: 'calavera-acuarela',
    label: 'Calavera acuarela',
    description: 'Chibi de acuarela sobre papel blanco, personaje tierno abajo y frase arriba.',
    textStyle: 'watercolor-handwritten',
    prompt: [
      'Adorable chibi watercolor illustration on clean white textured paper, NOT a photograph, soft pastel washes,',
      'a tiny cute skeleton character whose head is a round white skull with big black oval',
      'eye sockets, no skin, no hair, no human face, wearing a black hooded winter coat with',
      'white fur trim and brown leather harness, small reindeer antlers on the hood,',
      'wide shot, the character is small and stands in soft snow in the lower half,',
      'its head below the vertical center, two gentle brown reindeer beside it pulling',
      'a small red wooden sleigh in the lower background,',
      'snowy pine trees and pale blue winter mist in the background,',
      'delicate ink outlines, storybook children illustration style, tender and funny mood.',
      'IMPORTANT COMPOSITION: keep the entire upper third as blank white paper with no',
      'characters, trees or objects there, reserved for handwritten text added later.',
      'No text, no letters, no words, no signature, no watermark, no logo.',
    ].join(' '),
  },
  'luna-nocturna': {
    id: 'luna-nocturna',
    label: 'Luna nocturna',
    description: 'Viñeta nocturna lo-fi de Luna, el estilo actual de la marca.',
    textStyle: 'night-quote',
    prompt: [
      'Lo-fi 2D night illustration, NOT a photograph, a cute expressive domestic ferret named Luna with cream face',
      'and brown mask markings sitting calmly on the hood of a vintage car in soft rain,',
      'holding a warm glowing mug, overlooking distant city lights and dark hills,',
      'deep obsidian black sky, electric blue, neon violet and warm golden accents,',
      'clean digital art, cozy melancholic mood, reflective wet surfaces.',
      'IMPORTANT COMPOSITION: keep a large clean empty dark area in the upper third,',
      'reserved for a quote added later.',
      'No text, no letters, no words, no signature, no watermark, no logo.',
    ].join(' '),
  },
}

export function resolveFormat(format) {
  return IMAGE_FORMATS[format] || IMAGE_FORMATS['4:5']
}

export function resolvePreset(preset) {
  return IMAGE_PRESETS[preset] || IMAGE_PRESETS['dalemaick-luna']
}

export function buildPresetPrompt({ preset, topic, category, format }) {
  const selected = resolvePreset(preset)
  const fmt = resolveFormat(format)
  const theme = String(topic || '').trim()
  const mood = theme
    ? ` Emotional theme of the scene: ${theme}${category ? ` (${category})` : ''}.`
    : ''
  return `${fmt.id} composition, ${fmt.width}x${fmt.height}. ${selected.prompt}${mood}`
}
