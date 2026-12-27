@echo off
setlocal
if not defined NODE_INCLUDE exit /b 1
if exist build exit /b 1
if exist pack exit /b 1
set "SHERPA_ONNXRUNTIME_INCLUDE_DIR=%CD%\onnxruntime-win-x64-1.24.4\include"
set "SHERPA_ONNXRUNTIME_LIB_DIR=%CD%\onnxruntime-win-x64-1.24.4\lib"
git -C sherpa apply "%~dp0sherpa.patch" || exit /b 1
cmake -G Ninja -S sherpa -B build -DCMAKE_BUILD_TYPE=Release -DCMAKE_POLICY_VERSION_MINIMUM=3.5 -DBUILD_SHARED_LIBS=ON -DSHERPA_ONNX_ENABLE_BINARY=OFF -DSHERPA_ONNX_ENABLE_GPU=ON -DSHERPA_ONNX_ENABLE_WEBSOCKET=OFF -DSHERPA_ONNX_ENABLE_PORTAUDIO=OFF -DSHERPA_ONNX_ENABLE_TTS=OFF || exit /b 1
cmake --build build --target sherpa-onnx-c-api -j 4 || exit /b 1
mkdir pack\node_modules || exit /b 1
for %%p in (sherpa-onnx-node sherpa-onnx-win-x64) do (
  xcopy "node_modules\%%p" "pack\node_modules\%%p\" /E /I /Q || exit /b 1
)
copy /Y build\bin\sherpa-onnx-c-api.dll pack\node_modules\sherpa-onnx-win-x64\ || exit /b 1
for %%b in (asrbridge voicebridge) do (
  cl /LD /EHsc /O2 /I"%NODE_INCLUDE%" "%~dp0%%b.cc" /Fo"build\%%b.obj" /link /OUT:pack\%%b.node || exit /b 1
)
