import { EqualStencilFunc, ReplaceStencilOp, Shape, ShapeGeometry } from 'three';

export const ROOM_MASK = 1;
export const BOARD_MASK = 2;

export function roundedPanelGeometry(width, height, radius = 16) {
  // Keep the corner radius in screen pixels while using a unit-size mesh.
  const r = Math.min(radius, width / 2, height / 2);
  const rx = width > 0 ? r / width : 0;
  const ry = height > 0 ? r / height : 0;
  const left = -0.5, right = 0.5, bottom = -0.5, top = 0.5;
  const shape = new Shape();
  shape.moveTo(left + rx, bottom);
  shape.lineTo(right - rx, bottom);
  shape.quadraticCurveTo(right, bottom, right, bottom + ry);
  shape.lineTo(right, top - ry);
  shape.quadraticCurveTo(right, top, right - rx, top);
  shape.lineTo(left + rx, top);
  shape.quadraticCurveTo(left, top, left, top - ry);
  shape.lineTo(left, bottom + ry);
  shape.quadraticCurveTo(left, bottom, left + rx, bottom);
  shape.closePath();

  const geometry = new ShapeGeometry(shape, 6);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) + 0.5, position.getY(i) + 0.5);
  }
  return geometry;
}

export function writePanelMask(material, mask) {
  material.stencilWrite = true;
  material.stencilRef = mask;
  material.stencilWriteMask = mask;
  material.stencilZPass = ReplaceStencilOp;
}

export function clipToPanel(material, mask) {
  material.stencilWrite = true;
  material.stencilRef = mask;
  material.stencilFuncMask = mask;
  material.stencilFunc = EqualStencilFunc;
  material.stencilWriteMask = 0;
}
