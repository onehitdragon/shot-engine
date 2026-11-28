#version 300 es
precision highp float;

const int TRANSPARENT_OPAQUE = 0;
const int TRANSPARENT_MASK = 1;
const int TRANSPARENT_BLEND = 2;

uniform int u_transparentMode;
uniform float u_alphaCutoff;
uniform vec4 u_color;

void main(){
  vec4 color = u_color;
  if(u_transparentMode == TRANSPARENT_MASK){
    if(color.a < u_alphaCutoff){
      discard;
    }
  }
}
