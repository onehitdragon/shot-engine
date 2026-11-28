#version 300 es

uniform mat4 u_lightVPMat4;
uniform mat4 u_modelMat4;
layout (location = 0) in vec3 a_Position;
void main(){
  gl_Position = u_lightVPMat4 * u_modelMat4 * vec4(a_Position, 1.0);
}
