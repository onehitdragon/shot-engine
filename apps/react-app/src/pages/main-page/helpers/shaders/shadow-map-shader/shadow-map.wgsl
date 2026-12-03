struct Instance{
  model: mat4x4f,
  normal: mat3x3f
};
struct VSInput{
  @location(0) position: vec3f,
  @builtin(instance_index) instanceIdx: u32
};
struct VSOutput{
  @builtin(position) position: vec4f
};

@group(0) @binding(0) var<storage, read> instances: array<Instance>;
@group(1) @binding(0) var<uniform> lightVP: mat4x4f;

@vertex
fn vsMain(vsInput: VSInput) -> VSOutput{
  var instance = instances[vsInput.instanceIdx];
  var vsOutput: VSOutput;
  vsOutput.position = lightVP * instance.model * vec4f(vsInput.position, 1.0);
  return vsOutput;
}
