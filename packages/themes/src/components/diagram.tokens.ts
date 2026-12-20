import { fade, joinCss, lightDark, mix, tokenRef } from './token-helpers';

/**
 * Design tokens of the `@tectra-ng/diagram` canvas: background and grid, node bodies and their kinds, ports,
 * connectors, labels, selection and focus.
 */
export const diagramTokens = {
  root: {
    background: lightDark(tokenRef('surface-50'), tokenRef('surface-950')),
    color: tokenRef('text-primary'),
    fontFamily: 'inherit',
    fontSize: '13px',
    lineHeight: '1.5',
    borderRadius: '0',
    focusRing: joinCss('inset 0 0 0 2px ', tokenRef('focus-ring-color')),
  },
  grid: {
    color: lightDark(fade(tokenRef('surface-300'), '55%'), fade(tokenRef('surface-700'), '55%')),
    width: '1px',
  },
  node: {
    fill: tokenRef('surface-card'),
    stroke: lightDark(tokenRef('surface-300'), tokenRef('surface-700')),
    strokeWidth: '1px',
    radius: '8px',
    cardRadius: tokenRef('radius-xl'),
    color: tokenRef('text-primary'),
    hoverStroke: lightDark(tokenRef('surface-400'), tokenRef('surface-600')),
    padding: '8px',
  },
  note: {
    fill: lightDark(mix(tokenRef('warn-base'), '16%', tokenRef('surface-card')), mix(tokenRef('warn-base'), '24%', tokenRef('surface-card'))),
    stroke: lightDark(mix(tokenRef('warn-base'), '40%', tokenRef('surface-card')), mix(tokenRef('warn-base'), '45%', tokenRef('surface-card'))),
    color: tokenRef('text-primary'),
  },
  container: {
    fill: lightDark(fade(tokenRef('surface-100'), '30%'), fade(tokenRef('surface-900'), '30%')),
    stroke: lightDark(tokenRef('surface-300'), tokenRef('surface-700')),
    headerColor: tokenRef('text-muted'),
    headerFontSize: '12px',
    headerFontWeight: tokenRef('font-weight-semibold'),
  },
  frame: {
    stroke: tokenRef('text-muted'),
    strokeWidth: '1.5px',
    dash: '6 4',
    labelColor: tokenRef('text-muted'),
  },
  port: {
    size: '10px',
    fill: tokenRef('surface-card'),
    stroke: tokenRef('text-muted'),
    strokeWidth: '1.5px',
    activeStroke: tokenRef('primary-base'),
    activeFill: tokenRef('surface-card'),
  },
  connector: {
    color: lightDark(tokenRef('surface-500'), tokenRef('surface-400')),
    width: '2px',
    hoverColor: lightDark(tokenRef('surface-700'), tokenRef('surface-200')),
    selectedColor: tokenRef('primary-base'),
    surface: tokenRef('surface-card'),
    muted: lightDark(tokenRef('surface-200'), tokenRef('surface-700')),
    invalidColor: tokenRef('danger-base'),
  },
  label: {
    color: tokenRef('text-primary'),
    fontSize: '12px',
    fontWeight: tokenRef('font-weight-semibold'),
    nodeFontSize: '13px',
    nodeFontWeight: tokenRef('font-weight-medium'),
    background: lightDark(tokenRef('surface-50'), tokenRef('surface-950')),
    paddingX: '4px',
    paddingY: '1px',
    radius: tokenRef('radius-xs'),
  },
  selection: {
    color: tokenRef('primary-base'),
    width: '2px',
    offset: '3px',
  },
  handle: {
    hit: '24px',
    size: '8px',
    fill: tokenRef('surface-card'),
    radius: '2px',
    insertSize: '10px',
    segmentLength: '16px',
  },
  guide: {
    color: tokenRef('primary-base'),
  },
  band: {
    fill: tokenRef('surface-card'),
    border: tokenRef('surface-border'),
    headerFill: lightDark(tokenRef('surface-50'), tokenRef('surface-900')),
    headerColor: tokenRef('text-primary'),
    headerFontSize: '12px',
    headerFontWeight: tokenRef('font-weight-semibold'),
  },
  palette: {
    gap: tokenRef('space-2'),
    itemPadding: tokenRef('space-2'),
    itemRadius: tokenRef('radius-md'),
    itemColor: tokenRef('text-primary'),
    itemHoverBackground: lightDark(tokenRef('surface-100'), tokenRef('surface-800')),
    itemFontSize: '12px',
    thumbnailSize: '44px',
    headingColor: tokenRef('text-muted'),
    headingFontSize: '12px',
    headingFontWeight: tokenRef('font-weight-semibold'),
    dragBackground: tokenRef('surface-card'),
    dragShadow: tokenRef('shadow-overlay'),
  },
  ruler: {
    size: '20px',
    background: tokenRef('surface-card'),
    border: tokenRef('surface-border'),
    tick: tokenRef('text-muted'),
    color: tokenRef('text-muted'),
    fontSize: '10px',
  },
  marquee: {
    fill: fade(tokenRef('primary-base'), '90%'),
    stroke: tokenRef('primary-base'),
    radius: tokenRef('radius-xs'),
  },
  placeholder: {
    fill: lightDark(fade(tokenRef('surface-200'), '40%'), fade(tokenRef('surface-800'), '40%')),
    stroke: tokenRef('text-muted'),
    color: tokenRef('text-muted'),
  },
  motion: {
    duration: tokenRef('motion-duration'),
    easing: tokenRef('motion-easing'),
  },
};

/** Type of the diagram design tokens. */
export type TectraDiagramTokens = typeof diagramTokens;
