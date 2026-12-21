import { token } from './colors.js'

export const SEPARATED_PAIR_PREFIX = 'pair:'

export const PERSON_W = 120
export const PERSON_H = 120
export const PERSON_R = 28
export const UNION_W = 24
export const UNION_H = PERSON_H
export const UNKNOWN_W = 60
export const UNKNOWN_H = PERSON_H
export const UNKNOWN_R = 18
export const COMPACT_SCALE = 0.6
export const COMPACT_R = PERSON_R * COMPACT_SCALE
export const COMPACT_W = 40
export const COMPACT_JOIN_GAP = -18
export const MAX_ORBIT_MEDIAS = 3
export const ORBIT_RADIUS = 55
export const ORBIT_MEDIA_SIZE = 22

export const LOD_SHADOW_MIN_SCALE = 0.6
export const LOD_DETAIL_MIN_SCALE = 0.35
export const LOD_LABEL_FADE_IN = 0.45
export const LOD_LABEL_FADE_OUT = 0.28
export const CULL_MARGIN = 140

export const JITTER_RADIUS = 8
export const FLOAT_AMPLITUDE = 0
export const FLOAT_SPEED = 0.0004
export const REPULSION_RADIUS = 90
export const REPULSION_STRENGTH = 2
export const ANGLE_VARIATION = Math.PI / 6

export const ENTRANCE_CAMERA_DURATION = 1100
export const ENTRANCE_CAMERA_FROM_SCALE = 1.3
export const ENTRANCE_NODE_DURATION = 360
export const ENTRANCE_REDUCED_DURATION = 200
export const ENTRANCE_LINE_DELAY = 200
export const ENTRANCE_LINE_DURATION = 500
export const ENTRANCE_ORBIT_DELAY = 300
export const ENTRANCE_ORBIT_DURATION = 400
export const ENTRANCE_ORBIT_STAGGER = 100

export const NO_PHOTO_ICON_SCALE = 0.6

export const INIT_MAX_SCALE = 1.2

export const NODE_LABEL_Y = PERSON_R + 24
export const NODE_LABEL_LINE = 15

export const COLORS = {
  nodeAlive: token('line-soft'),
  nodeDead: token('line'),
  noPhotoIcon: token('line-strong'),
  borderAlive: token('a700'),
  borderDead: token('muted'),
  text: token('ink'),
  textLight: token('muted'),
  linkUnknown: token('muted'),
  placeholder: token('tree-canvas-unknown-mark'),
  placeholderBorder: token('tree-canvas-unknown-border'),
  placeholderFill: token('line'),
}
export const SIB_STRAIGHT_DX = 48
