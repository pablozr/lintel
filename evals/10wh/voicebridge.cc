#include <cstdint>
#include <node_api.h>
#include <windows.h>
#define API(fn)                                                                \
  auto fn##Ptr = reinterpret_cast<decltype(&fn)>(                              \
      GetProcAddress(GetModuleHandleW(nullptr), #fn))
static napi_value decode(napi_env env, napi_callback_info info) {
  API(napi_get_cb_info);
  API(napi_get_value_external);
  API(napi_throw_error);
  API(napi_get_undefined);
  napi_value args[18], ret;
  size_t argc = 18;
  napi_get_cb_infoPtr(env, info, &argc, args, nullptr, nullptr);
  void *handles[18] = {};
  if (argc < 2 || argc > 17) {
    napi_throw_errorPtr(env, nullptr, "invalid batch");
    return nullptr;
  }
  for (size_t i = 0; i < argc; i++)
    if (napi_get_value_externalPtr(env, args[i], &handles[i]) != napi_ok ||
        !handles[i]) {
      napi_throw_errorPtr(env, nullptr, "expected Sherpa handles");
      return nullptr;
    }
  using Fn = int (*)(const void *, void **, int32_t, float *);
  auto fn = reinterpret_cast<Fn>(GetProcAddress(
      GetModuleHandleW(L"sherpa-onnx-c-api.dll"), "LintelBatchVoices"));
  if (!fn) {
    napi_throw_errorPtr(env, nullptr, "missing Sherpa export");
    return nullptr;
  }

  API(napi_create_arraybuffer);
  void *out = nullptr;
  if (napi_create_arraybufferPtr(env, 192 * (argc - 1) * sizeof(float), &out,
                                 &ret) != napi_ok ||
      !fn(handles[0], handles + 1, static_cast<int32_t>(argc - 1),
          static_cast<float *>(out))) {
    napi_throw_errorPtr(env, nullptr, "voice batch failed");
    return nullptr;
  }
  return ret;
}
NAPI_MODULE_INIT() {
  API(napi_create_function);
  napi_value f;
  if (!napi_create_functionPtr ||
      napi_create_functionPtr(env, "decode", 6, decode, nullptr, &f) != napi_ok)
    return nullptr;
  return f;
}
