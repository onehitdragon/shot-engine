struct Camera{
  vp: mat4x4f,
  proj: mat4x4f,
  view: mat4x4f,
  position: vec3f
};
struct VSInput{
  @location(0) position: vec3f,
};
struct VSOutput{
  @builtin(position) position: vec4f,
  @location(0) localPosition: vec3f,
};

@group(0) @binding(0) var<uniform> camera: Camera;
@group(1) @binding(0) var envMap: texture_cube<f32>;
@group(1) @binding(1) var envSampler: sampler;

@vertex
fn vsMain(vsInput: VSInput) -> VSOutput {
  var vsOutput: VSOutput;
  var viewNoTranslate = mat4x4f(
    camera.view[0], camera.view[1], camera.view[2], vec4f(0.0, 0.0, 0.0, 1.0)
  );
  vsOutput.position = camera.proj * viewNoTranslate * vec4f(vsInput.position, 1.0);
  vsOutput.position = vsOutput.position.xyww; // ensure z ndc = 1
  vsOutput.localPosition = vsInput.position;
  return vsOutput;
}

@fragment
fn fsMain(vsOutput: VSOutput) -> @location(0) vec4f {
  var dir = normalize(vsOutput.localPosition);
  var color = textureSample(envMap, envSampler, dir).rgb;
  color = postprocess(color);
  return vec4f(color, 1.0);
}
fn postprocess(color: vec3f) -> vec3f{
  // reinhard tone mapping
  var output = color / (color + vec3f(1.0));

  // gamma correction
  var gamma = 2.2;
  output = pow(output, vec3f(1.0/gamma));

  return output;
}
