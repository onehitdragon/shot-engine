#version 300 es

layout (std140) uniform Matrices{
    mat4 u_vpMat4;
    mat4 u_viewMat4;
};
in vec4 a_Position;
in vec3 a_Color;
out vec3 v_Color;
void main(){
    v_Color = a_Color;
    gl_Position = u_vpMat4 * a_Position;
}