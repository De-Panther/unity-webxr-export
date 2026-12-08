Module['WebXR'] = Module['WebXR'] || {};

// WebGPU support. When a Unity 6 build targets WebGPU there is no WebGL context:
// frames reach the XR compositor through the WebXR/WebGPU binding (XRGPUBinding).
Module['WebXR'].gpuDevice = null;
// Devices created from an XR compatible adapter. Only one of these can be used with XRGPUBinding.
Module['WebXR'].xrCompatibleDevices = new WeakSet();

if (typeof navigator !== 'undefined' && navigator.gpu && navigator.gpu.requestAdapter) {
  (function () {
    var requestAdapter = navigator.gpu.requestAdapter.bind(navigator.gpu);
    var captureDevice = function (adapter) {
      if (adapter) {
        var requestDevice = adapter.requestDevice.bind(adapter);
        adapter.requestDevice = function (descriptor) {
          return requestDevice(descriptor).then(function (device) {
            if (device) {
              Module['WebXR'].xrCompatibleDevices.add(device);
            }
            return device;
          });
        };
      }
      return adapter;
    };
    // XRGPUBinding needs a device created from an XR compatible adapter.
    // Without WebXR, or when no XR compatible adapter is found, the original request is used,
    // and the device is not marked as XR compatible, so VR and AR are reported as unsupported.
    navigator.gpu.requestAdapter = function (options) {
      if (!navigator.xr) {
        return requestAdapter(options);
      }
      return requestAdapter(Object.assign({}, options, { xrCompatible: true })).then(function (adapter) {
        return adapter ? captureDevice(adapter) : requestAdapter(options);
      });
    };
  })();
}

// Unity's canvas texture is sampled when each eye is drawn into the XR projection layer.
// The device that configures Unity's canvas is the one kept for XR, also after a device loss.
if (typeof GPUCanvasContext !== 'undefined' && GPUCanvasContext.prototype.configure) {
  (function () {
    var configure = GPUCanvasContext.prototype.configure;
    GPUCanvasContext.prototype.configure = function (config) {
      if (config && (!Module['canvas'] || this.canvas === Module['canvas'])) {
        Module['WebXR'].gpuDevice = Module['WebXR'].xrCompatibleDevices.has(config.device) ? config.device : null;
        var usage = (config.usage !== undefined) ? config.usage : GPUTextureUsage.RENDER_ATTACHMENT;
        config = Object.assign({}, config, { usage: usage | GPUTextureUsage.TEXTURE_BINDING });
      }
      return configure.call(this, config);
    };
  })();
}

setTimeout(function () {
    if (GL && GL.createContext)
    {
        GL.createContextOld = GL.createContext;
        GL.createContext = function (canvas, webGLContextAttributes)
        {
            var contextAttributes = {
                xrCompatible: true
            };

            if (webGLContextAttributes) {
                for (var attribute in webGLContextAttributes) {
                    contextAttributes[attribute] = webGLContextAttributes[attribute];
                }
            }
            
            return GL.createContextOld(canvas, contextAttributes);
        }

        const shaderBug = `#version 300 es

#define HLSLCC_ENABLE_UNIFORM_BUFFERS 1
#if HLSLCC_ENABLE_UNIFORM_BUFFERS
#define UNITY_UNIFORM
#else
#define UNITY_UNIFORM uniform
#endif
#define UNITY_SUPPORTS_UNIFORM_LOCATION 0
#if UNITY_SUPPORTS_UNIFORM_LOCATION
#define UNITY_LOCATION(x) layout(location = x)
#define UNITY_BINDING(x) layout(binding = x, std140)
#else
#define UNITY_LOCATION(x)
#define UNITY_BINDING(x) layout(std140)
#endif
uniform 	vec4 _ScaleBias;
uniform 	vec4 _ScaleBiasRt;
out highp vec2 vs_TEXCOORD0;
vec4 u_xlat0;
int u_xlati0;
uvec2 u_xlatu0;
vec4 u_xlat1;
int u_xlati4;
void main()
{
    u_xlati0 = int(uint(uint(gl_VertexID) & 1u));
    u_xlatu0.y = uint(uint(gl_VertexID) >> 1u);
    u_xlati4 = (-u_xlati0) + (-int(u_xlatu0.y));
    u_xlati0 = u_xlati0 + int(u_xlatu0.y);
    u_xlatu0.x = uint(uint(u_xlati0) & 1u);
    u_xlat1.xw = vec2(u_xlatu0.yx);
    vs_TEXCOORD0.xy = u_xlat1.xw * _ScaleBias.xy + _ScaleBias.zw;
    u_xlati0 = u_xlati4 + 1;
    u_xlatu0.x = uint(uint(u_xlati0) & 1u);
    u_xlat1.y = float(u_xlatu0.x);
    u_xlat0.xy = u_xlat1.xy * _ScaleBiasRt.xy + _ScaleBiasRt.zw;
    u_xlat0.z = float(-1.0);
    u_xlat0.w = float(1.0);
    gl_Position = u_xlat0 * vec4(2.0, -2.0, 1.0, 1.0) + vec4(-1.0, 1.0, 0.0, 0.0);
    return;
}`
        GL.getSourceOld = GL.getSource;
        // Fix for an issue of wrong values in draw display shader
        GL.getSource = function (shader, count, string, length) {
          var source = GL.getSourceOld(shader, count, string, length);
          if (shaderBug == source) {
            source = source.replace("vs_TEXCOORD0.xy = u_xlat1.xw * _ScaleBias.xy + _ScaleBias.zw;",
              "vs_TEXCOORD0.xy = u_xlat1.xw * vec2(1.0, 1.0);");
          }
          return source
        }

        Module.dynCall_v = Module.dynCall_v || function (cb) {
          return getWasmTableEntry(cb)();
        };
        Module.dynCall_vi = Module.dynCall_vi || function (cb, arg1) {
          return getWasmTableEntry(cb)(arg1);
        };
        Module.dynCall_vii = Module.dynCall_vii || function (cb, arg1, arg2) {
          return getWasmTableEntry(cb)(arg1, arg2);
        };
        Module.dynCall_viffffffff = Module.dynCall_viffffffff || function (cb, arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9) {
          return getWasmTableEntry(cb)(arg1, arg2, arg3, arg4, arg5, arg6, arg7, arg8, arg9);
        };
    }


    (function () {
      'use strict';
    
      function XRData() {
        this.leftViewRotation =  [0, 0, 0, 1];
        this.rightViewRotation = [0, 0, 0, 1];
        this.leftViewPosition =  [0, 0, 0];
        this.rightViewPosition = [0, 0, 0];
        this.gamepads = [];
        this.controllerA = new XRControllerData();
        this.controllerB = new XRControllerData();
        this.handLeft = new XRHandData();
        this.handRight = new XRHandData();
        this.viewerHitTestPose = new XRHitPoseData();
        this.frameNumber = 0;
        this.touchIDs = [];
        this.touches = [];
        this.eventsNamesToIDs = {};
        this.CreateTouch = function (pageElement, xPercentage, yPercentage) {
          var touchID = 0;
          while (this.touchIDs.includes(touchID))
          {
            touchID++;
          }
          var touch = new XRTouch(touchID, pageElement, xPercentage, yPercentage);
          this.touchIDs.push(touchID);
          this.touches.push(touch);
          return touch;
        }
        this.RemoveTouch = function (touch) {
          touch.ended = true;
          this.touchIDs = this.touchIDs.filter(function(item) {
            return item !== touch.identifier
          });
          this.touches = this.touches.filter(function(item) {
            return item !== touch
          });
        }
        this.SendTouchEvent = function(JSEventsObject, eventName, target, changedTouches) {
          var touchEvent = new XRTouchEvent(eventName, target, this.touches, this.touches, changedTouches);
          JSEventsObject.eventHandlers[this.eventsNamesToIDs[eventName]].eventListenerFunc(touchEvent);
        }
      }
      
      function XRControllerData() {
        this.frameIndex = 0;
        this.enabledIndex = 0;
        this.handIndex = 0;
        this.positionXIndex = 0;
        this.positionYIndex = 0;
        this.positionZIndex = 0;
        this.rotationXIndex = 0;
        this.rotationYIndex = 0;
        this.rotationZIndex = 0;
        this.rotationWIndex = 0;
        this.gripPositionXIndex = 0;
        this.gripPositionYIndex = 0;
        this.gripPositionZIndex = 0;
        this.gripRotationXIndex = 0;
        this.gripRotationYIndex = 0;
        this.gripRotationZIndex = 0;
        this.gripRotationWIndex = 0;
        this.triggerIndex = 0;
        this.squeezeIndex = 0;
        this.thumbstickIndex = 0;
        this.thumbstickXIndex = 0;
        this.thumbstickYIndex = 0;
        this.touchpadIndex = 0;
        this.touchpadXIndex = 0;
        this.touchpadYIndex = 0;
        this.buttonAIndex = 0;
        this.buttonBIndex = 0;
        this.updatedGripIndex = 0;
        this.gamepad = null;
        this.profiles = [];
        this.updatedProfiles = 0;

        this.setIndices = function(index) {
          this.frameIndex = index++;
          this.enabledIndex = index++;
          this.handIndex = index++;
          this.positionXIndex = index++;
          this.positionYIndex = index++;
          this.positionZIndex = index++;
          this.rotationXIndex = index++;
          this.rotationYIndex = index++;
          this.rotationZIndex = index++;
          this.rotationWIndex = index++;
          this.triggerIndex = index++;
          this.triggerTouchedIndex = index++;
          this.squeezeIndex = index++;
          this.squeezeTouchedIndex = index++;
          this.thumbstickIndex = index++;
          this.thumbstickTouchedIndex = index++;
          this.thumbstickXIndex = index++;
          this.thumbstickYIndex = index++;
          this.touchpadIndex = index++;
          this.touchpadTouchedIndex = index++;
          this.touchpadXIndex = index++;
          this.touchpadYIndex = index++;
          this.buttonAIndex = index++;
          this.buttonATouchedIndex = index++;
          this.buttonBIndex = index++;
          this.buttonBTouchedIndex = index++;
          this.updatedGripIndex = index++;
          this.gripPositionXIndex = index++;
          this.gripPositionYIndex = index++;
          this.gripPositionZIndex = index++;
          this.gripRotationXIndex = index++;
          this.gripRotationYIndex = index++;
          this.gripRotationZIndex = index++;
          this.gripRotationWIndex = index;
        }
      }
    
      function XRHandData() {
        this.frameIndex = 0;
        this.enabledIndex = 0;
        this.handIndex = 0;
        this.triggerIndex = 0;
        this.squeezeIndex = 0;
        this.pointerPositionXIndex = 0;
        this.pointerPositionYIndex = 0;
        this.pointerPositionZIndex = 0;
        this.pointerRotationXIndex = 0;
        this.pointerRotationYIndex = 0;
        this.pointerRotationZIndex = 0;
        this.pointerRotationWIndex = 0;
        this.jointsStartIndex = 0;
        this.poses = new Float32Array(16 * 25);
        this.radii = new Float32Array(25);
        this.jointQuaternion = new Float32Array(4);
        this.jointIndex = 0;
        this.bufferJointIndex = 0;
        this.handValuesType = 0;
        this.hasRadii = false;
        this.pinchSelectDistanceStart = 0.014;
        this.pinchSelectDistanceEnd = 0.015;
        this.pinchDistance = 1;
        this.thumbTip = 4 * 16;
        this.indexTip = 9 * 16;

        this.setIndices = function(index) {
          this.frameIndex = index++;
          this.enabledIndex = index++;
          this.handIndex = index++;
          this.triggerIndex = index++;
          this.squeezeIndex = index++;
          this.pointerPositionXIndex = index++;
          this.pointerPositionYIndex = index++;
          this.pointerPositionZIndex = index++;
          this.pointerRotationXIndex = index++;
          this.pointerRotationYIndex = index++;
          this.pointerRotationZIndex = index++;
          this.pointerRotationWIndex = index++;
          this.jointsStartIndex = index;
        }
      }
    
      function XRHitPoseData() {
        this.frameIndex = 0;
        this.availableIndex = 0;
        this.positionIndices = [0, 0, 0];
        this.rotationIndices = [0, 0, 0, 0];

        this.setIndices = function(index) {
          this.frameIndex = index++;
          this.availableIndex = index++;
          this.positionIndices[0] = index++;
          this.positionIndices[1] = index++;
          this.positionIndices[2] = index++;
          this.rotationIndices[0] = index++;
          this.rotationIndices[1] = index++;
          this.rotationIndices[2] = index++;
          this.rotationIndices[3] = index;
        }
      }
    
      function lerp(start, end, percentage)
      {
        return start + (end - start) * percentage;
      }
    
      function XRTouch(touchID, pageElement, xPercentage, yPercentage) {
        this.identifier = touchID;
        this.ended = false;
        var rect = pageElement.getBoundingClientRect();
        // It was pageElement.size / window.devicePixelRatio, but now we treat devicePixelRatio in XR session as 1
        this.clientX = lerp(rect.left, rect.left + pageElement.width / 1, xPercentage);
        this.clientY = lerp(rect.top, rect.top + pageElement.height / 1, yPercentage);
        this.layerX = this.clientX;
        this.layerY = this.clientY;
        this.offsetX = this.clientX;
        this.offsetY = this.clientY;
        this.pageX = this.clientX;
        this.pageY = this.clientY;
        this.x = this.clientX;
        this.y = this.clientY;
        this.screenX = this.clientX;
        this.screenY = this.clientY;
        this.movementX = 0; // diff between movements
        this.movementY = 0; // diff between movements
        this.UpdateTouch = function (pageElement, xPercentage, yPercentage) {
          var rect = pageElement.getBoundingClientRect();
          var newClientX = lerp(rect.left, rect.left + pageElement.width / 1, xPercentage);
          var newClientY = lerp(rect.top, rect.top + pageElement.height / 1, yPercentage);
          this.movementX = newClientX-this.clientX;
          this.movementY = newClientY-this.clientY;
          this.clientX = newClientX;
          this.clientY = newClientY;
          this.layerX = this.clientX;
          this.layerY = this.clientY;
          this.offsetX = this.clientX;
          this.offsetY = this.clientY;
          this.pageX = this.clientX;
          this.pageY = this.clientY;
          this.x = this.clientX;
          this.y = this.clientY;
          this.screenX = this.clientX;
          this.screenY = this.clientY;
        }
        this.HasMovement = function () {
          return (this.movementX != 0 || this.movementY != 0);
        }
        this.ResetMovement = function () {
          this.movementX = 0;
          this.movementY = 0;
        }
      }
      
      function XRTouchEvent(eventName, target, touches, targetTouchs, changedTouches) {
        this.type = eventName;
        this.target = target;
        this.touches = touches;
        this.targetTouches = targetTouchs;
        this.changedTouches = changedTouches;
        this.ctrlKey = false;
        this.altKey = false;
        this.metaKey = false;
        this.shiftKey = false;
        this.preventDefault = function () {};
      }
    
      function XRManager() {
        this.xrSession = null;
        this.viewerSpace = null;
        this.viewerHitTestSource = null;
        this.xrData = new XRData();
        this.canvas = null;
        this.ctx = null;
        this.gameModule = null;
        this.polyfill = null;
        this.didNotifyUnity = false;
        this.isARSupported = false;
        this.isVRSupported = false;
        this.onInputEvent = null;
        this.onSessionVisibilityEvent = null;
        this.BrowserObject = null;
        this.JSEventsObject = null;
        this.touchEventQueue = [];
        this.isWebGPUMode = false;
        this.xrGpuBinding = null;
        this.xrGpuLayer = null;
        this.xrGpuCanvasCtx = null;
        this.xrGpuBlit = null;
        this.xrSubImages = [];
        this.xrViewsCount = 2;
        this.xrEyeWidth = 0;
        this.xrEyeHeight = 0;
        this.xrSubImageWarned = false;
        this.xrNotifyWaitFrames = 0;
        this.xrProjectionMatrix = new Float32Array(16);
        this.init();
      }

      XRManager.prototype.queueTouchEvent = function (eventName, target, changedTouches) {
        var touchesSnapshot = this.xrData.touches.slice();
        var touchEvent = new XRTouchEvent(
          eventName,
          target,
          touchesSnapshot,
          touchesSnapshot,
          changedTouches.slice()
        );
      
        this.touchEventQueue.push(touchEvent);
      }

      XRManager.prototype.dispatchQueuedTouchEvents = function () {
        while (this.touchEventQueue.length > 0) {
          var touchEvent = this.touchEventQueue.shift();
          this.JSEventsObject.eventHandlers[
            this.xrData.eventsNamesToIDs[touchEvent.type]
          ].eventListenerFunc(touchEvent);
        }
      }

      XRManager.prototype.init = function () {
        if (window.WebXRPolyfill) {
          if (window.WebXRPolyfillConfig) {
            // Configuration options can be found at https://github.com/immersive-web/webxr-polyfill#new-webxrpolyfillconfig
            // Added WebXR Polyfill Config option in the WebGLTemplates setting.
            // Can add there "window.WebXRPolyfillConfig = {...}" with the desired configuration.
            this.polyfill = new WebXRPolyfill(window.WebXRPolyfillConfig);
          } else {
            this.polyfill = new WebXRPolyfill();
          }
        }
        
        this.attachEventListeners();
        var thisXRMananger = this;
        navigator.xr.isSessionSupported('immersive-vr').then(function (supported) {
          thisXRMananger.isVRSupported = supported && thisXRMananger.canPresent(false);
          if (Module.WebXR.unityLoaded)
          {
            document.dispatchEvent(new CustomEvent('onVRSupportedCheck', { detail:{supported:thisXRMananger.isVRSupported} }));
            thisXRMananger.UpdateXRCapabilities();
          }
        });
    
        navigator.xr.isSessionSupported('immersive-ar').then(function (supported) {
          thisXRMananger.isARSupported = supported && thisXRMananger.canPresent(true);
          if (Module.WebXR.unityLoaded)
          {
            document.dispatchEvent(new CustomEvent('onARSupportedCheck', { detail:{supported:thisXRMananger.isARSupported} }));
            thisXRMananger.UpdateXRCapabilities();
          }
        });
      }
    
    
      XRManager.prototype.attachEventListeners = function () {
        var onToggleAr = this.toggleAr.bind(this);
        var onToggleVr = this.toggleVr.bind(this);
        var onUnityLoaded = this.unityLoaded.bind(this);
        var onToggleHitTest = this.toggleHitTest.bind(this);
        var onCallHapticPulse = this.hapticPulse.bind(this);

        Module.WebXR.onUnityLoaded = onUnityLoaded;
        Module.WebXR.toggleAR = onToggleAr;
        Module.WebXR.toggleVR = onToggleVr;
        Module.WebXR.toggleHitTest = onToggleHitTest;
        Module.WebXR.callHapticPulse = onCallHapticPulse;
      }
    
      XRManager.prototype.onRequestARSession = function () {
        if (!this.isARSupported) return;
        if (this.BrowserObject.pauseAsyncCallbacks) {
          this.BrowserObject.pauseAsyncCallbacks();
        }
        this.BrowserObject.mainLoop.pause();
        var thisXRMananger = this;
        var tempRender = function () {
          if (thisXRMananger.isWebGPUMode) {
            return;
          }
          thisXRMananger.ctx.clearColor(0, 0, 0, 0);
          thisXRMananger.ctx.clear(thisXRMananger.ctx.COLOR_BUFFER_BIT | thisXRMananger.ctx.DEPTH_BUFFER_BIT);
        }
        window.requestAnimationFrame( tempRender );
        var arRequiredFeatures = thisXRMananger.gameModule.WebXR.Settings.ARRequiredReferenceSpace;
        if (thisXRMananger.isWebGPUMode) {
          arRequiredFeatures = arRequiredFeatures.concat(['webgpu']);
        }
        navigator.xr.requestSession('immersive-ar', {
          requiredFeatures: arRequiredFeatures,
          optionalFeatures: thisXRMananger.gameModule.WebXR.Settings.AROptionalFeatures
        }).then(function (session) {
          session.isImmersive = true;
          session.isInSession = true;
          session.isAR = true;
          Module.WebXR.xrSession = session;
          thisXRMananger.xrSession = session;
          thisXRMananger.onSessionStarted(session);
        }).catch(function (error) {
          if (thisXRMananger.BrowserObject.resumeAsyncCallbacks) {
            thisXRMananger.BrowserObject.resumeAsyncCallbacks();
          }
          thisXRMananger.BrowserObject.mainLoop.resume();
        });
      }
    
      XRManager.prototype.onRequestVRSession = function () {
        if (!this.isVRSupported) return;
        if (this.BrowserObject.pauseAsyncCallbacks) {
          this.BrowserObject.pauseAsyncCallbacks();
        }
        this.BrowserObject.mainLoop.pause();
        var thisXRMananger = this;
        var tempRender = function () {
          if (thisXRMananger.isWebGPUMode) {
            return;
          }
          thisXRMananger.ctx.clearColor(0, 0, 0, 0);
          thisXRMananger.ctx.clear(thisXRMananger.ctx.COLOR_BUFFER_BIT | thisXRMananger.ctx.DEPTH_BUFFER_BIT);
        }
        window.requestAnimationFrame( tempRender );
        var requiredFeatures = thisXRMananger.gameModule.WebXR.Settings.VRRequiredReferenceSpace;
        if (thisXRMananger.isWebGPUMode) {
          // Without the 'webgpu' feature the session can't be presented, so the browser should reject it.
          requiredFeatures = requiredFeatures.concat(['webgpu']);
        }
        navigator.xr.requestSession('immersive-vr', {
          requiredFeatures: requiredFeatures,
          optionalFeatures: thisXRMananger.gameModule.WebXR.Settings.VROptionalFeatures
        }).then(function (session) {
          session.isImmersive = true;
          session.isInSession = true;
          session.isAR = false;
          Module.WebXR.xrSession = session;
          thisXRMananger.xrSession = session;
          thisXRMananger.onSessionStarted(session);
        }).catch(function (error) {
          if (thisXRMananger.BrowserObject.resumeAsyncCallbacks) {
            thisXRMananger.BrowserObject.resumeAsyncCallbacks();
          }
          thisXRMananger.BrowserObject.mainLoop.resume();
        });
      }
    
      XRManager.prototype.exitXRSession = function () {
        if (!this.xrSession || !this.xrSession.isInSession) {
          console.warn('No XR display to exit XR mode');
          return;
        }
    
        this.xrSession.end();
      }
    
      XRManager.prototype.onEndSession = function (xrSessionEvent) {
        if (xrSessionEvent.session) {
          xrSessionEvent.session.isInSession = false;
          xrSessionEvent.session.removeEventListener('select', this.onInputEvent);
          xrSessionEvent.session.removeEventListener('selectstart', this.onInputEvent);
          xrSessionEvent.session.removeEventListener('selectend', this.onInputEvent);
          xrSessionEvent.session.removeEventListener('squeeze', this.onInputEvent);
          xrSessionEvent.session.removeEventListener('squeezestart', this.onInputEvent);
          xrSessionEvent.session.removeEventListener('squeezeend', this.onInputEvent);
          xrSessionEvent.session.removeEventListener('visibilitychange', this.onSessionVisibilityEvent);
        }
    
        if (this.viewerHitTestSource) {
          this.viewerHitTestSource.cancel();
          this.viewerHitTestSource = null;
        }
        
        this.removeRemainingTouches();
        this.touchEventQueue.length = 0;

        HEAPF32[this.xrData.controllerA.frameIndex] = -1; // XRControllerData.frame
        HEAPF32[this.xrData.controllerB.frameIndex] = -1; // XRControllerData.frame
        HEAPF32[this.xrData.controllerA.enabledIndex] = 0; // XRControllerData.enabled
        HEAPF32[this.xrData.controllerB.enabledIndex] = 0; // XRControllerData.enabled

        HEAPF32[this.xrData.handLeft.frameIndex] = -1; // XRHandData.frame
        HEAPF32[this.xrData.handRight.frameIndex] = -1; // XRHandData.frame
        HEAPF32[this.xrData.handLeft.enabledIndex] = 0; // XRHandData.enabled
        HEAPF32[this.xrData.handRight.enabledIndex] = 0; // XRHandData.enabled

        // Unity is told that XR ended only if it was told that XR started.
        if (this.didNotifyUnity) {
          this.gameModule.WebXR.OnEndXR();
        }
        this.didNotifyUnity = false;
        var pixelRatio = Module.devicePixelRatio || window.devicePixelRatio || 1;
        this.canvas.width = this.canvas.parentElement.clientWidth * pixelRatio;
        this.canvas.height = this.canvas.parentElement.clientHeight * pixelRatio;

        if (this.BrowserObject.pauseAsyncCallbacks) {
          this.BrowserObject.pauseAsyncCallbacks();
        }
        this.BrowserObject.mainLoop.pause();
        if (this.isWebGPUMode) {
          this.endWebGPUSession();
        } else {
          this.ctx.dontClearAlphaOnly = false;
          this.ctx.bindFramebuffer(this.ctx.FRAMEBUFFER, null);
        }
        var thisXRMananger = this;
        window.setTimeout(function () {
          if (thisXRMananger.BrowserObject.resumeAsyncCallbacks) {
            thisXRMananger.BrowserObject.resumeAsyncCallbacks();
          }
          thisXRMananger.BrowserObject.mainLoop.resume();
        });
      }
      
      XRManager.prototype.removeRemainingTouches = function () {
        while (this.xrData.touches.length > 0)
        {
          var touch = this.xrData.touches[0];
          this.xrData.RemoveTouch(touch);
          this.xrData.SendTouchEvent(this.JSEventsObject, "touchend", this.canvas, [touch]);
        }
      }
      
      XRManager.prototype.onInputSourceEvent = function (xrInputSourceEvent) {
        if (xrInputSourceEvent.type && xrInputSourceEvent.inputSource
            && xrInputSourceEvent.inputSource.handedness != 'none') {
          var hand = 0;
          var inputSource = xrInputSourceEvent.inputSource;
          var xrData = this.xrData;
          var controller = this.xrData.controllerA;
          if (inputSource.handedness == 'left') {
              hand = 1;
              controller = this.xrData.controllerB;
          } else if (inputSource.handedness == 'right') {
              hand = 2;
          }
          
          HEAPF32[controller.enabledIndex] = 1; // XRControllerData.enabled
          HEAPF32[controller.handIndex] = hand; // XRControllerData.hand
          
          switch (xrInputSourceEvent.type) {
            case "select":
              HEAPF32[controller.triggerIndex] = 1; // XRControllerData.trigger
              break;
            case "selectstart":
              HEAPF32[controller.triggerIndex] = 1; // XRControllerData.trigger
              break;
            case "selectend":
              HEAPF32[controller.triggerIndex] = 0; // XRControllerData.trigger
              break;
            case "squeeze":
              HEAPF32[controller.squeezeIndex] = 1; // XRControllerData.squeeze
              break;
            case "squeezestart":
              HEAPF32[controller.squeezeIndex] = 1; // XRControllerData.squeeze
              break;
            case "squeezeend":
              HEAPF32[controller.squeezeIndex] = 0; // XRControllerData.squeeze
              break;
          }
          
          if (hand == 0 || hand == 2) {
            HEAPF32[xrData.handRight.squeezeIndex] = HEAPF32[controller.squeezeIndex]; // XRHandData.squeeze
          } else {
            HEAPF32[xrData.handLeft.squeezeIndex] = HEAPF32[controller.squeezeIndex]; // XRHandData.squeeze
          }
        } else {
          var xPercentage = 0.5;
          var yPercentage = 0.5;
          var inputSource = xrInputSourceEvent.inputSource;
          if (inputSource) {
            if (inputSource.gamepad &&
                inputSource.gamepad.axes) {
              xPercentage = (inputSource.gamepad.axes[0] + 1.0) * 0.5;
              yPercentage = (inputSource.gamepad.axes[1] + 1.0) * 0.5;
            }
            switch (xrInputSourceEvent.type) {
              case "select": // 9 touchmove
                // no need to call touchmove here
                break;
              case "selectstart": // 7 touchstart
                inputSource.xrTouchObject = this.xrData.CreateTouch(this.canvas, xPercentage, yPercentage);
                this.queueTouchEvent("touchstart", this.canvas, [inputSource.xrTouchObject]);
                break;
              case "selectend": // 8 touchend
                if (inputSource.xrTouchObject) {
                  this.xrData.RemoveTouch(inputSource.xrTouchObject);
                  this.queueTouchEvent("touchend", this.canvas, [inputSource.xrTouchObject]);
                  inputSource.xrTouchObject = null;
                }
                break;
            }
          }
        }
      }

      XRManager.prototype.onVisibilityChange = function (event) {
        this.gameModule.WebXR.OnVisibilityChange(this.xrSession.visibilityState);
      }

      XRManager.prototype.toggleAr = function () {
        if (!this.gameModule)
        {
          return;
        }
        if (this.xrSession && this.xrSession.isInSession) {
          this.exitXRSession();
        } else {
          this.onRequestARSession();
        }
      }
    
      XRManager.prototype.toggleVr = function () {
        if (!this.gameModule)
        {
          return;
        }
        if (this.xrSession && this.xrSession.isInSession) {
          this.exitXRSession();
        } else {
          this.onRequestVRSession();
        }
      }
    
      XRManager.prototype.toggleHitTest = function () {
        if (!this.gameModule)
        {
          return;
        }
        if (this.xrSession && this.xrSession.isInSession && this.xrSession.isAR) {
          if (this.viewerHitTestSource) {
            this.viewerHitTestSource.cancel();
            this.viewerHitTestSource = null;
          } else {
            var thisXRMananger = this;
            this.xrSession.requestReferenceSpace('local').then(function (refSpace) {
              thisXRMananger.xrSession.localRefSpace = refSpace;
            });
            this.xrSession.requestReferenceSpace('viewer').then(function (refSpace) {
              thisXRMananger.viewerSpace = refSpace;
              thisXRMananger.xrSession.requestHitTestSource({space: thisXRMananger.viewerSpace}).then(function (hitTestSource) {
                thisXRMananger.viewerHitTestSource = hitTestSource;
              });
            });
          }
        }
      }
      
      XRManager.prototype.hapticPulse = function (hapticPulseAction) {
        var controller = null;
        switch(hapticPulseAction.detail.controller)
        {
          case 0:
          case 2:
            controller = this.xrData.controllerA;
            break;
          case 1:
            controller = this.xrData.controllerB;
            break;
        }
        if (controller && HEAPF32[controller.enabledIndex] == 1 && controller.gamepad && controller.gamepad.hapticActuators && controller.gamepad.hapticActuators.length > 0)
        {
          controller.gamepad.hapticActuators[0].pulse(hapticPulseAction.detail.intensity, hapticPulseAction.detail.duration);
        }
      }
    
      XRManager.prototype.setGameModule = function (gameModule) {
        if (gameModule && !this.gameModule) {
          this.gameModule = gameModule;
          this.canvas = this.gameModule.canvas;
          this.ctx = this.gameModule.ctx;
    
          var thisXRMananger = this;
          this.JSEventsObject = this.gameModule.WebXR.GetJSEventsObject();
          for (var i = 0; i < this.JSEventsObject.eventHandlers.length; i++) {
            this.xrData.eventsNamesToIDs[this.JSEventsObject.eventHandlers[i].eventTypeString] = i;
          }
          this.BrowserObject = this.gameModule.WebXR.GetBrowserObject();
          this.BrowserObject.requestAnimationFrame = function (func) {
            if (thisXRMananger.xrSession && thisXRMananger.xrSession.isInSession) {
              if (thisXRMananger.isWebGPUMode) {
                // Unity finished rendering the current XR frame into the canvas.
                thisXRMananger.blitWebGPUFrame();
              }
              return thisXRMananger.xrSession.requestAnimationFrame(function (time, xrFrame) {
                thisXRMananger.animate(xrFrame);
                // Patch: dispatch Unity touch events inside XR rAF
                thisXRMananger.dispatchQueuedTouchEvents();
                func(time);
                // Fix for an issue of switch to setTimeout instead of rAF
                if (thisXRMananger.BrowserObject.mainLoop.timingMode == 0) {
                  _emscripten_set_main_loop_timing(1, 1);
                }
              });
            } else {
              window.requestAnimationFrame(func);
            }
          };

          // WebGPU builds have no WebGL context.
          this.isWebGPUMode = !this.ctx;
          if (this.isWebGPUMode) {
            Module.WebXR.startRenderSpectatorCamera = function () {};
            return;
          }

          Module.WebXR.startRenderSpectatorCamera = function () {
            Module.WebXR.isSpectatorCameraRendering = true;
            thisXRMananger.ctx.bindFramebuffer(thisXRMananger.ctx.FRAMEBUFFER, null);
          }

          // bindFramebuffer frameBufferObject null in XRSession should use XRWebGLLayer FBO instead
          thisXRMananger.ctx.oldBindFramebuffer = thisXRMananger.ctx.bindFramebuffer;
          thisXRMananger.ctx.bindFramebuffer = function (target, fbo) {
            if (!fbo && !Module.WebXR.isSpectatorCameraRendering) {
              if (thisXRMananger.xrSession && thisXRMananger.xrSession.isInSession) {
                if (thisXRMananger.xrSession.renderState.baseLayer) {
                  fbo = thisXRMananger.xrSession.renderState.baseLayer.framebuffer
                }
              }
            }
            return thisXRMananger.ctx.oldBindFramebuffer(target, fbo)
          };
        }
      }
    
      XRManager.prototype.unityLoaded = function (event) {
        Module.WebXR.unityLoaded = 'true';
    
        this.setGameModule(event.detail.module);
        this.isVRSupported = this.isVRSupported && this.canPresent(false);
        this.isARSupported = this.isARSupported && this.canPresent(true);

        document.dispatchEvent(new CustomEvent('onARSupportedCheck', { detail:{supported:this.isARSupported} }));
        document.dispatchEvent(new CustomEvent('onVRSupportedCheck', { detail:{supported:this.isVRSupported} }));
    
        this.UpdateXRCapabilities();
        
        this.onInputEvent = this.onInputSourceEvent.bind(this);
        this.onSessionVisibilityEvent = this.onVisibilityChange.bind(this);
      }
    
      XRManager.prototype.UpdateXRCapabilities = function() {
        // Send browser capabilities to Unity.
        this.gameModule.WebXR.OnXRCapabilities(this.isARSupported, this.isVRSupported);
      }
      
      // http://answers.unity.com/answers/11372/view.html
      XRManager.prototype.quaternionFromMatrix = function(offset, matrix, quaternion) {
        quaternion[3] = Math.sqrt( Math.max( 0, 1 + matrix[offset+0] + matrix[offset+5] + matrix[offset+10] ) ) / 2; 
        quaternion[0] = Math.sqrt( Math.max( 0, 1 + matrix[offset+0] - matrix[offset+5] - matrix[offset+10] ) ) / 2; 
        quaternion[1] = Math.sqrt( Math.max( 0, 1 - matrix[offset+0] + matrix[offset+5] - matrix[offset+10] ) ) / 2; 
        quaternion[2] = Math.sqrt( Math.max( 0, 1 - matrix[offset+0] - matrix[offset+5] + matrix[offset+10] ) ) / 2; 
        quaternion[0] *= Math.sign( quaternion[0] * ( matrix[offset+6] - matrix[offset+9] ) );
        quaternion[1] *= Math.sign( quaternion[1] * ( matrix[offset+8] - matrix[offset+2] ) );
        quaternion[2] *= Math.sign( quaternion[2] * ( matrix[offset+1] - matrix[offset+4] ) );
      }

      XRManager.prototype.vector3Distance = function(ax, ay, az, bx, by, bz) {
        return Math.sqrt(
          Math.pow(ax - bx, 2) +
          Math.pow(ay - by, 2) +
          Math.pow(az - bz, 2));
      }

      XRManager.prototype.getXRControllersData = function(frame, inputSources, refSpace, xrData) {
        HEAPF32[xrData.handLeft.frameIndex] = xrData.frameNumber; // XRHandData.frame
        HEAPF32[xrData.handRight.frameIndex] = xrData.frameNumber; // XRHandData.frame
        HEAPF32[xrData.handLeft.enabledIndex] = 0; // XRHandData.enabled
        HEAPF32[xrData.handRight.enabledIndex] = 0; // XRHandData.enabled
        HEAPF32[xrData.controllerA.frameIndex] = xrData.frameNumber; // XRControllerData.frame
        HEAPF32[xrData.controllerB.frameIndex] = xrData.frameNumber; // XRControllerData.frame
        HEAPF32[xrData.controllerA.enabledIndex] = 0; // XRControllerData.enabled
        HEAPF32[xrData.controllerB.enabledIndex] = 0; // XRControllerData.enabled
        if (!inputSources || !inputSources.length || inputSources.length == 0) {
          this.removeRemainingTouches();
          return;
        }
        var touchesToSend = [];
        for (var i = 0; i < inputSources.length; i++) {
          var inputSource = inputSources[i];
          // Show the input source if it has a grip space
          if (inputSource.hand) {
            var xrHand = xrData.handLeft;
            HEAPF32[xrHand.handIndex] = 1; // XRHandData.hand
            if (inputSource.handedness == 'right') {
              xrHand = xrData.handRight;
              HEAPF32[xrHand.handIndex] = 2; // XRHandData.hand
            }
            HEAPF32[xrHand.enabledIndex] = 1; // XRHandData.enabled

            if (xrHand.handValuesType == 0) {
              if (inputSource.hand.values) {
                xrHand.handValuesType = 1
              } else {
                xrHand.handValuesType = 2
              }
            }
            if (!frame.fillPoses(
                xrHand.handValuesType == 1 ? inputSource.hand.values() : inputSource.hand,
                refSpace,
                xrHand.poses)) {
              HEAPF32[xrHand.enabledIndex] = 0; // XRHandData.enabled
              continue;
            }
            if (!xrHand.hasRadii)
            {
              xrHand.hasRadii = frame.fillJointRadii(
                xrHand.handValuesType == 1 ? inputSource.hand.values() : inputSource.hand,
                xrHand.radii);
            }
            xrHand.bufferJointIndex = xrHand.jointsStartIndex;
            for (var j = 0; j < 25; j++) {
              xrHand.jointIndex = j*16;
              if (!isNaN(xrHand.poses[xrHand.jointIndex])) {
                HEAPF32[xrHand.bufferJointIndex++] = xrHand.poses[xrHand.jointIndex+12]; // XRJointData.position.x
                HEAPF32[xrHand.bufferJointIndex++] = xrHand.poses[xrHand.jointIndex+13]; // XRJointData.position.y
                HEAPF32[xrHand.bufferJointIndex++] = -xrHand.poses[xrHand.jointIndex+14]; // XRJointData.position.z
                this.quaternionFromMatrix(xrHand.jointIndex, xrHand.poses, xrHand.jointQuaternion);
                HEAPF32[xrHand.bufferJointIndex++] = -xrHand.jointQuaternion[0]; // XRJointData.rotation.x
                HEAPF32[xrHand.bufferJointIndex++] = -xrHand.jointQuaternion[1]; // XRJointData.rotation.y
                HEAPF32[xrHand.bufferJointIndex++] = xrHand.jointQuaternion[2]; // XRJointData.rotation.z
                HEAPF32[xrHand.bufferJointIndex++] = xrHand.jointQuaternion[3]; // XRJointData.rotation.w
                if (!isNaN(xrHand.radii[j])) {
                  HEAPF32[xrHand.bufferJointIndex] = xrHand.radii[j]; // XRJointData.radius
                }
                xrHand.bufferJointIndex++;
              }
            }
            // Get pointer pose for hand
            var inputRayPose = frame.getPose(inputSource.targetRaySpace, refSpace);
            if (inputRayPose) {
              var position = inputRayPose.transform.position;
              var orientation = inputRayPose.transform.orientation;
              HEAPF32[xrHand.pointerPositionXIndex] = position.x; // XRHandData.pointerPositionX
              HEAPF32[xrHand.pointerPositionYIndex] = position.y; // XRHandData.pointerPositionY
              HEAPF32[xrHand.pointerPositionZIndex] = -position.z; // XRHandData.pointerPositionZ
              HEAPF32[xrHand.pointerRotationXIndex] = -orientation.x; // XRHandData.pointerRotationX
              HEAPF32[xrHand.pointerRotationYIndex] = -orientation.y; // XRHandData.pointerRotationY
              HEAPF32[xrHand.pointerRotationZIndex] = orientation.z; // XRHandData.pointerRotationZ
              HEAPF32[xrHand.pointerRotationWIndex] = orientation.w; // XRHandData.pointerRotationW
            }
            xrHand.pinchDistance = 1;
            if (!isNaN(xrHand.poses[xrHand.thumbTip])
                && !isNaN(xrHand.poses[xrHand.indexTip])) {
              xrHand.pinchDistance = this.vector3Distance(xrHand.poses[xrHand.thumbTip + 12],
                xrHand.poses[xrHand.thumbTip + 13],
                xrHand.poses[xrHand.thumbTip + 14],
                xrHand.poses[xrHand.indexTip + 12],
                xrHand.poses[xrHand.indexTip + 13],
                xrHand.poses[xrHand.indexTip + 14]);
            }
            if (HEAPF32[xrHand.triggerIndex] === 0) {
              HEAPF32[xrHand.triggerIndex] = xrHand.pinchDistance <= xrHand.pinchSelectDistanceStart ? 1 : 0;
            } else {
              HEAPF32[xrHand.triggerIndex] = xrHand.pinchDistance > xrHand.pinchSelectDistanceEnd ? 0 : 1;
            }
          } else if (inputSource.gripSpace) {
            var inputRayPose = frame.getPose(inputSource.targetRaySpace, refSpace);
            if (inputRayPose) {
              var position = inputRayPose.transform.position;
              var orientation = inputRayPose.transform.orientation;
              var hand = 0;
              var controller = xrData.controllerA;
              if (inputSource.handedness == 'left') {
                hand = 1;
                controller = xrData.controllerB;
              } else if (inputSource.handedness == 'right') {
                hand = 2;
              }
              
              HEAPF32[controller.enabledIndex] = 1; // XRControllerData.enabled
              HEAPF32[controller.handIndex] = hand; // XRControllerData.hand

              if (controller.updatedProfiles == 0 && inputSource.profiles.length > 0) {
                controller.profiles = inputSource.profiles;
                controller.updatedProfiles = 1;
              }
              
              HEAPF32[controller.positionXIndex] = position.x; // XRControllerData.positionX
              HEAPF32[controller.positionYIndex] = position.y; // XRControllerData.positionY
              HEAPF32[controller.positionZIndex] = -position.z; // XRControllerData.positionZ
              
              HEAPF32[controller.rotationXIndex] = -orientation.x; // XRControllerData.rotationX
              HEAPF32[controller.rotationYIndex] = -orientation.y; // XRControllerData.rotationY
              HEAPF32[controller.rotationZIndex] = orientation.z; // XRControllerData.rotationZ
              HEAPF32[controller.rotationWIndex] = orientation.w; // XRControllerData.rotationW

              if (inputSource.gripSpace) {
                var inputPose = frame.getPose(inputSource.gripSpace, refSpace);
                if (inputPose) {
                  var gripPosition = inputPose.transform.position;
                  var gripOrientation = inputPose.transform.orientation;

                  HEAPF32[controller.gripPositionXIndex] = gripPosition.x; // XRControllerData.gripPositionX
                  HEAPF32[controller.gripPositionYIndex] = gripPosition.y; // XRControllerData.gripPositionY
                  HEAPF32[controller.gripPositionZIndex] = -gripPosition.z; // XRControllerData.gripPositionZ

                  HEAPF32[controller.gripRotationXIndex] = -gripOrientation.x; // XRControllerData.gripRotationX
                  HEAPF32[controller.gripRotationYIndex] = -gripOrientation.y; // XRControllerData.gripRotationY
                  HEAPF32[controller.gripRotationZIndex] = gripOrientation.z; // XRControllerData.gripRotationZ
                  HEAPF32[controller.gripRotationWIndex] = gripOrientation.w; // XRControllerData.gripRotationW

                  HEAPF32[controller.updatedGripIndex] = 1; // XRControllerData.updatedGrip
                }
              }
              
              // if there's gamepad, use the xr-standard mapping
              if (inputSource.gamepad) {
                for (var j = 0; j < inputSource.gamepad.buttons.length; j++) {
                  switch (j) {
                    case 0:
                      HEAPF32[controller.triggerIndex] = inputSource.gamepad.buttons[j].value; // XRControllerData.trigger
                      HEAPF32[controller.triggerTouchedIndex] = inputSource.gamepad.buttons[j].touched; // XRControllerData.triggerTouched
                      break;
                    case 1:
                      HEAPF32[controller.squeezeIndex] = inputSource.gamepad.buttons[j].value; // XRControllerData.squeeze
                      HEAPF32[controller.squeezeTouchedIndex] = inputSource.gamepad.buttons[j].touched; // XRControllerData.squeezeTouched
                      break;
                    case 2:
                      HEAPF32[controller.touchpadIndex] = inputSource.gamepad.buttons[j].value; // XRControllerData.touchpad
                      HEAPF32[controller.touchpadTouchedIndex] = inputSource.gamepad.buttons[j].touched; // XRControllerData.touchpadTouched
                      break;
                    case 3:
                      HEAPF32[controller.thumbstickIndex] = inputSource.gamepad.buttons[j].value; // XRControllerData.thumbstick
                      HEAPF32[controller.thumbstickTouchedIndex] = inputSource.gamepad.buttons[j].touched; // XRControllerData.thumbstickTouched
                      break;
                    case 4:
                      HEAPF32[controller.buttonAIndex] = inputSource.gamepad.buttons[j].value; // XRControllerData.buttonA
                      HEAPF32[controller.buttonATouchedIndex] = inputSource.gamepad.buttons[j].touched; // XRControllerData.buttonATouched
                      break;
                    case 5:
                      HEAPF32[controller.buttonBIndex] = inputSource.gamepad.buttons[j].value; // XRControllerData.buttonB
                      HEAPF32[controller.buttonBTouchedIndex] = inputSource.gamepad.buttons[j].touched; // XRControllerData.buttonBTouched
                      break;
                  }
                }
                
                if (HEAPF32[controller.triggerIndex] <= 0.02) {
                  HEAPF32[controller.triggerIndex] = 0;
                } else if (HEAPF32[controller.triggerIndex] >= 0.98) {
                  HEAPF32[controller.triggerIndex] = 1;
                }
                
                if (HEAPF32[controller.squeezeIndex] <= 0.02) {
                  HEAPF32[controller.squeezeIndex] = 0;
                } else if (HEAPF32[controller.squeezeIndex] >= 0.98) {
                  HEAPF32[controller.squeezeIndex] = 1;
                }
                
                for (var j = 0; j < inputSource.gamepad.axes.length; j++) {
                  switch (j) {
                    case 0:
                      HEAPF32[controller.touchpadXIndex] = inputSource.gamepad.axes[j]; // XRControllerData.touchpadX
                      break;
                    case 1:
                      HEAPF32[controller.touchpadYIndex] = -inputSource.gamepad.axes[j]; // XRControllerData.touchpadY
                      break;
                    case 2:
                      HEAPF32[controller.thumbstickXIndex] = inputSource.gamepad.axes[j]; // XRControllerData.thumbstickX
                      break;
                    case 3:
                      HEAPF32[controller.thumbstickYIndex] = -inputSource.gamepad.axes[j]; // XRControllerData.thumbstickY
                      break;
                  }
                }
              }
              controller.gamepad = inputSource.gamepad;
            }
          } else if (inputSource.xrTouchObject && !inputSource.xrTouchObject.ended && inputSource.gamepad && inputSource.gamepad.axes) {
            inputSource.xrTouchObject.UpdateTouch( this.canvas,
                                                   (inputSource.gamepad.axes[0] + 1.0) * 0.5,
                                                   (inputSource.gamepad.axes[1] + 1.0) * 0.5);
            if (inputSource.xrTouchObject.HasMovement()) {
              touchesToSend.push(inputSource.xrTouchObject);
            }
          }
        }
        if (touchesToSend.length > 0) {
          this.queueTouchEvent("touchmove", this.canvas, touchesToSend);
          for (var i = 0; i < touchesToSend.length; i++) {
            touchesToSend[i].ResetMovement();
          }
        }
      }
    
      // A WebGPU build presents only through XRGPUBinding with Unity's device.
      XRManager.prototype.canPresent = function (isAR) {
        return !this.isWebGPUMode ||
          (typeof XRGPUBinding !== 'undefined' && !!Module['WebXR'].gpuDevice);
      }

      XRManager.prototype.startWebGPULayer = function (session, webXRSettings) {
        try {
          var binding = new XRGPUBinding(session, Module['WebXR'].gpuDevice);
          var layerInit = {
            colorFormat: binding.getPreferredColorFormat ? binding.getPreferredColorFormat() : navigator.gpu.getPreferredCanvasFormat(),
            textureUsage: GPUTextureUsage.RENDER_ATTACHMENT
          };
          if (webXRSettings.UseFramebufferScaleFactor) {
            layerInit.scaleFactor = (webXRSettings.UseNativeResolution && binding.nativeProjectionScaleFactor)
              ? binding.nativeProjectionScaleFactor : webXRSettings.FramebufferScaleFactor;
          }
          var layer = binding.createProjectionLayer(layerInit);
          session.updateRenderState({ layers: [layer] });
          this.xrGpuBinding = binding;
          this.xrGpuLayer = layer;
          this.xrGpuCanvasCtx = this.canvas.getContext('webgpu');
          this.xrViewsCount = 2;
          this.prepareWebGPUFrame();
          return true;
        } catch (error) {
          console.error('WebXR: could not create the WebGPU projection layer: ' + error);
          return false;
        }
      }

      // Unity renders the eyes side by side into the canvas (sideBySide mirror blit).
      // Unity reads canvas.width/height while Module.WebXR.isInXR is set.
      XRManager.prototype.prepareWebGPUFrame = function () {
        var layer = this.xrGpuLayer;
        if (!layer) {
          return;
        }
        var width = this.getWebGPUEyeWidth() * this.xrViewsCount;
        var height = this.getWebGPUEyeHeight();
        if (this.canvas.width != width || this.canvas.height != height) {
          this.canvas.width = width;
          this.canvas.height = height;
        }
      }

      // The eye size comes from the sub image viewport once a frame was acquired:
      // a layer texture can also hold both eyes side by side.
      XRManager.prototype.getWebGPUEyeWidth = function () {
        return this.xrEyeWidth || this.xrGpuLayer.textureWidth;
      }

      XRManager.prototype.getWebGPUEyeHeight = function () {
        return this.xrEyeHeight || this.xrGpuLayer.textureHeight;
      }

      // In a WebGPU session the projection matrix is for a [0, 1] clip-space depth range.
      // Unity expects [-1, 1], so the depth row of a copy is converted: z' = 2z - w.
      XRManager.prototype.getProjectionMatrix = function (view) {
        var matrix = view.projectionMatrix;
        if (!this.isWebGPUMode) {
          return matrix;
        }
        var converted = this.xrProjectionMatrix;
        converted.set(matrix);
        for (var column = 0; column < 4; column++) {
          converted[column * 4 + 2] = 2 * matrix[column * 4 + 2] - matrix[column * 4 + 3];
        }
        return converted;
      }

      // Sub images are only valid during the current XRFrame.
      XRManager.prototype.acquireWebGPUSubImages = function (pose) {
        this.xrSubImages.length = 0;
        if (!this.xrGpuLayer) {
          return;
        }
        try {
          for (var i = 0; i < pose.views.length; i++) {
            var view = pose.views[i];
            this.xrSubImages[view.eye === 'right' ? 1 : 0] = this.xrGpuBinding.getViewSubImage(this.xrGpuLayer, view);
          }
          var viewport = this.xrSubImages[0] && this.xrSubImages[0].viewport;
          if (viewport) {
            this.xrEyeWidth = viewport.width;
            this.xrEyeHeight = viewport.height;
          }
        } catch (error) {
          // The frame is skipped. Warn once, this can repeat every frame.
          this.xrSubImages.length = 0;
          if (!this.xrSubImageWarned) {
            this.xrSubImageWarned = true;
            console.warn('WebXR: getViewSubImage failed, skipping frames: ' + error);
          }
        }
      }

      XRManager.prototype.notifyUnityWebGPU = function (session, pose) {
        var layer = this.xrGpuLayer;
        if (!layer) {
          return;
        }
        var eyeCount = 1;
        for (var i = 0; i < pose.views.length; i++) {
          if (pose.views[i].eye === 'right') {
            eyeCount = 2;
          }
        }
        this.xrViewsCount = eyeCount;
        this.prepareWebGPUFrame();
        var width = this.getWebGPUEyeWidth();
        var height = this.getWebGPUEyeHeight();
        var leftRect = { x: 0, y: 0, w: 1 / eyeCount, h: 1 };
        var rightRect = { x: 0.5, y: 0, w: 0.5, h: 1 };
        HEAPF32[Module.XRSharedArrayOffset + 46] = width;
        HEAPF32[Module.XRSharedArrayOffset + 47] = height;
        HEAPF32[Module.XRSharedArrayOffset + 48] = 0;
        HEAPF32[Module.XRSharedArrayOffset + 49] = 0;
        HEAPF32[Module.XRSharedArrayOffset + 50] = width;
        HEAPF32[Module.XRSharedArrayOffset + 51] = height;
        HEAPF32[Module.XRSharedArrayOffset + 52] = width;
        HEAPF32[Module.XRSharedArrayOffset + 53] = 0;
        HEAPF32[Module.XRSharedArrayOffset + 54] = eyeCount;
        HEAPF32[Module.XRSharedArrayOffset + 55] = session.isAR ? 1 : 0;
        HEAPF32[Module.XRSharedArrayOffset + 56] = width * eyeCount;
        HEAPF32[Module.XRSharedArrayOffset + 57] = height;
        if (session.isAR) {
          this.gameModule.WebXR.OnStartAR(eyeCount, leftRect, rightRect);
        } else {
          this.gameModule.WebXR.OnStartVR(eyeCount, leftRect, rightRect);
        }
        this.gameModule.WebXR.OnVisibilityChange(session.visibilityState);
        this.didNotifyUnity = true;
      }

      // Draws each half of the side by side canvas into its eye's sub image
      // (array layer and viewport of the projection layer texture).
      XRManager.prototype.blitWebGPUFrame = function () {
        var subImages = this.xrSubImages;
        var device = Module['WebXR'].gpuDevice;
        if (!subImages[0] || !this.xrGpuCanvasCtx || !device) {
          return;
        }
        try {
          var format = subImages[0].colorTexture.format;
          var blit = this.xrGpuBlit;
          // The cached objects belong to one device, which changes if Unity creates a new one.
          if (!blit || blit.format !== format || blit.device !== device) {
            // The canvas holds sRGB encoded colors. An sRGB layer format encodes on write,
            // so the colors are decoded first to avoid encoding them twice.
            var output = /-srgb$/.test(format)
              ? 'vec4f(select(pow((c.rgb + 0.055) / 1.055, vec3f(2.4)), c.rgb / 12.92, c.rgb <= vec3f(0.04045)), c.a)'
              : 'c';
            var shader = device.createShaderModule({ code: [
              '@group(0) @binding(0) var src : texture_2d<f32>;',
              '@group(0) @binding(1) var smp : sampler;',
              '@group(0) @binding(2) var<uniform> area : vec2f;',
              'struct V { @builtin(position) pos : vec4f, @location(0) uv : vec2f };',
              '@vertex fn vs(@builtin(vertex_index) i : u32) -> V {',
              '  let xy = vec2f(f32((i << 1u) & 2u), f32(i & 2u));',
              '  var o : V;',
              '  o.pos = vec4f(xy * 2.0 - 1.0, 0.0, 1.0);',
              '  o.uv = vec2f(area.x + xy.x * area.y, 1.0 - xy.y);',
              '  return o;',
              '}',
              '@fragment fn fs(v : V) -> @location(0) vec4f {',
              '  let c = textureSampleLevel(src, smp, v.uv, 0.0);',
              '  return ' + output + ';',
              '}'
            ].join('\n') });
            blit = this.xrGpuBlit = {
              device: device,
              format: format,
              pipeline: device.createRenderPipeline({
                layout: 'auto',
                vertex: { module: shader, entryPoint: 'vs' },
                fragment: { module: shader, entryPoint: 'fs', targets: [{ format: format }] },
                primitive: { topology: 'triangle-list' }
              }),
              sampler: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }),
              areas: [
                device.createBuffer({ size: 8, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
                device.createBuffer({ size: 8, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
              ],
              count: 0
            };
          }
          var source = this.xrGpuCanvasCtx.getCurrentTexture().createView();
          var count = subImages[1] ? 2 : 1;
          // Each eye reads its part of the canvas: [start, width] in UV.
          if (blit.count !== count) {
            blit.count = count;
            for (var area = 0; area < count; area++) {
              device.queue.writeBuffer(blit.areas[area], 0, new Float32Array([area / count, 1 / count]));
            }
          }
          var encoder = device.createCommandEncoder();
          var previous = null;
          for (var eye = 0; eye < count; eye++) {
            var subImage = subImages[eye];
            var viewDescriptor = subImage.getViewDescriptor();
            // Clearing would erase the other eye when both share one texture layer.
            var sharesLayer = previous && previous.texture === subImage.colorTexture &&
              (previous.layer || 0) === (viewDescriptor.baseArrayLayer || 0);
            previous = { texture: subImage.colorTexture, layer: viewDescriptor.baseArrayLayer };
            var pass = encoder.beginRenderPass({
              colorAttachments: [{
                view: subImage.colorTexture.createView(viewDescriptor),
                loadOp: sharesLayer ? 'load' : 'clear',
                storeOp: 'store',
                clearValue: { r: 0, g: 0, b: 0, a: 1 }
              }]
            });
            var viewport = subImage.viewport;
            pass.setViewport(viewport.x, viewport.y, viewport.width, viewport.height, 0, 1);
            pass.setPipeline(blit.pipeline);
            pass.setBindGroup(0, device.createBindGroup({
              layout: blit.pipeline.getBindGroupLayout(0),
              entries: [
                { binding: 0, resource: source },
                { binding: 1, resource: blit.sampler },
                { binding: 2, resource: { buffer: blit.areas[eye] } }
              ]
            }));
            pass.draw(3);
            pass.end();
          }
          device.queue.submit([encoder.finish()]);
        } catch (error) {
          console.warn('WebXR: WebGPU frame blit failed: ' + error);
        }
        subImages.length = 0;
      }

      XRManager.prototype.endWebGPUSession = function () {
        this.xrGpuBinding = null;
        this.xrGpuLayer = null;
        this.xrGpuCanvasCtx = null;
        this.xrSubImages.length = 0;
        this.xrEyeWidth = 0;
        this.xrEyeHeight = 0;
        this.xrSubImageWarned = false;
        this.xrNotifyWaitFrames = 0;
      }

      XRManager.prototype.onSessionStarted = function (session) {
        var webXRSettings = this.gameModule.WebXR.Settings;
        var glLayer = null;
        if (this.isWebGPUMode) {
          if (!this.startWebGPULayer(session, webXRSettings)) {
            // Unity never started XR, so the session ends here without notifying Unity.
            session.isInSession = false;
            session.end().catch(function () {});
            this.endWebGPUSession();
            if (this.BrowserObject.resumeAsyncCallbacks) {
              this.BrowserObject.resumeAsyncCallbacks();
            }
            this.BrowserObject.mainLoop.resume();
            return;
          }
        } else {
          var glLayerOptions = {
            alpha: true,
            antialias: true,
            depth: true,
            stencil: true
          };
          if (webXRSettings.UseFramebufferScaleFactor) {
            var scaleFactor = webXRSettings.FramebufferScaleFactor;
            if (webXRSettings.UseNativeResolution && XRWebGLLayer.getNativeFramebufferScaleFactor) {
              scaleFactor = XRWebGLLayer.getNativeFramebufferScaleFactor(session);
            }
            glLayerOptions.framebufferScaleFactor = scaleFactor;
          }
          glLayer = new XRWebGLLayer(session, this.ctx, glLayerOptions);
          session.updateRenderState({ baseLayer: glLayer });
        }
        
        var refSpaceType = 'viewer';
        if (session.isImmersive) {
          refSpaceType = webXRSettings.VRRequiredReferenceSpace[0];
          if (session.isAR) {
            refSpaceType = webXRSettings.ARRequiredReferenceSpace[0];
            if (!this.isWebGPUMode) {
              this.ctx.dontClearAlphaOnly = true;
            }
          }
    
          var onSessionEnded = this.onEndSession.bind(this);
          session.addEventListener('end', onSessionEnded);
    
          if (glLayer) {
            this.canvas.width = glLayer.framebufferWidth;
            this.canvas.height = glLayer.framebufferHeight;
          }

          session.addEventListener('select', this.onInputEvent);
          session.addEventListener('selectstart', this.onInputEvent);
          session.addEventListener('selectend', this.onInputEvent);
          session.addEventListener('squeeze', this.onInputEvent);
          session.addEventListener('squeezestart', this.onInputEvent);
          session.addEventListener('squeezeend', this.onInputEvent);
          session.addEventListener('visibilitychange', this.onSessionVisibilityEvent);
    
          this.xrData.controllerA.setIndices(Module.ControllersArrayOffset);
          this.xrData.controllerB.setIndices(Module.ControllersArrayOffset + 34);
          this.xrData.handLeft.setIndices(Module.HandsArrayOffset);
          this.xrData.handRight.setIndices(Module.HandsArrayOffset + 212);
          this.xrData.viewerHitTestPose.setIndices(Module.ViewerHitTestPoseArrayOffset);
          this.xrData.controllerA.updatedProfiles = 0;
          this.xrData.controllerB.updatedProfiles = 0;
          this.xrData.controllerA.profiles = [];
          this.xrData.controllerB.profiles = [];
          HEAPF32[this.xrData.controllerA.updatedGripIndex] = 0; // XRControllerData.updatedGrip
          HEAPF32[this.xrData.controllerB.updatedGripIndex] = 0; // XRControllerData.updatedGrip
          HEAPF32[this.xrData.viewerHitTestPose.frameIndex] = -1; // XRHitPoseData.frame
          HEAPF32[this.xrData.viewerHitTestPose.availableIndex] = 0; // XRHitPoseData.available
        }
        var thisXRMananger = this;
        session.requestReferenceSpace(refSpaceType).then(function (refSpace) {
          session.refSpace = refSpace;
          var tempRaf = function (time, xrFrame) {
            if (thisXRMananger.animate(xrFrame))
            {
              if (thisXRMananger.BrowserObject.resumeAsyncCallbacks) {
                thisXRMananger.BrowserObject.resumeAsyncCallbacks();
              }
              thisXRMananger.BrowserObject.mainLoop.resume();
            } else {
              // No XR session yet
              session.requestAnimationFrame(tempRaf);
            }
          }
          session.requestAnimationFrame(tempRaf);
        });
      }
    
      XRManager.prototype.animate = function (frame) {
        var session = frame.session;
        if (!session) {
          return this.didNotifyUnity;
        }
        
        var glLayer = session.renderState.baseLayer;
        
        if (this.isWebGPUMode) {
          this.prepareWebGPUFrame();
        } else {
          if (this.canvas.width != glLayer.framebufferWidth ||
              this.canvas.height != glLayer.framebufferHeight)
          {
            this.canvas.width = glLayer.framebufferWidth;
            this.canvas.height = glLayer.framebufferHeight;
          }

          Module.WebXR.isSpectatorCameraRendering = false;
          this.ctx.bindFramebuffer(this.ctx.FRAMEBUFFER, glLayer.framebuffer);
          if (session.isAR) {
            // Workaround for Chromium depth bug https://bugs.chromium.org/p/chromium/issues/detail?id=1167450#c21
            this.ctx.depthMask(false);
            this.ctx.clear(this.ctx.DEPTH_BUFFER_BIT);
            this.ctx.depthMask(true);
          } else {
            this.ctx.clear(this.ctx.COLOR_BUFFER_BIT | this.ctx.DEPTH_BUFFER_BIT);
          }
        }
        
        var pose = frame.getViewerPose(session.refSpace);
        if (!pose) {
          return this.didNotifyUnity;
        }
    
        if (!session.isImmersive)
        {
          return this.didNotifyUnity;
        }
    
        var xrData = this.xrData;
        xrData.frameNumber++;
    
        for (var i = 0; i < pose.views.length; i++) {
          var view = pose.views[i];
          var transformMatrix = view.transform.matrix;
          if (view.eye === "left" || view.eye === "none") {
            HEAPF32.set(this.getProjectionMatrix(view), Module.XRSharedArrayOffset); // leftProjectionMatrix
            this.quaternionFromMatrix(0, transformMatrix, xrData.leftViewRotation);
            xrData.leftViewRotation[0] = -xrData.leftViewRotation[0];
            xrData.leftViewRotation[1] = -xrData.leftViewRotation[1];
            xrData.leftViewPosition[0] = transformMatrix[12];
            xrData.leftViewPosition[1] = transformMatrix[13];
            xrData.leftViewPosition[2] = -transformMatrix[14];
            HEAPF32.set(xrData.leftViewRotation, Module.XRSharedArrayOffset + 32); // leftViewRotation
            HEAPF32.set(xrData.leftViewPosition, Module.XRSharedArrayOffset + 40); // leftViewPosition
          } else if (view.eye === 'right') {
            HEAPF32.set(this.getProjectionMatrix(view), Module.XRSharedArrayOffset + 16); // rightProjectionMatrix
            this.quaternionFromMatrix(0, transformMatrix, xrData.rightViewRotation);
            xrData.rightViewRotation[0] = -xrData.rightViewRotation[0];
            xrData.rightViewRotation[1] = -xrData.rightViewRotation[1];
            xrData.rightViewPosition[0] = transformMatrix[12];
            xrData.rightViewPosition[1] = transformMatrix[13];
            xrData.rightViewPosition[2] = -transformMatrix[14];
            HEAPF32.set(xrData.rightViewRotation, Module.XRSharedArrayOffset + 36); // rightViewRotation
            HEAPF32.set(xrData.rightViewPosition, Module.XRSharedArrayOffset + 43); // rightViewPosition
          }
        }
    
        if (this.isWebGPUMode) {
          this.acquireWebGPUSubImages(pose);
        }

        this.getXRControllersData(frame, session.inputSources, session.refSpace, xrData);
    
        if (session.isAR && this.viewerHitTestSource) {
          HEAPF32[xrData.viewerHitTestPose.frameIndex] = xrData.frameNumber; // XRHitPoseData.frame
          var viewerHitTestResults = frame.getHitTestResults(this.viewerHitTestSource);
          if (viewerHitTestResults.length > 0) {
            var hitTestPose = viewerHitTestResults[0].getPose(session.localRefSpace);
            HEAPF32[xrData.viewerHitTestPose.availableIndex] = 1; // XRHitPoseData.available
            HEAPF32[xrData.viewerHitTestPose.positionIndices[0]] = hitTestPose.transform.position.x; // XRHitPoseData.position[0]
            var hitTestPoseBase = viewerHitTestResults[0].getPose(session.refSpace); // Ugly hack for y position on Samsung Internet
            HEAPF32[xrData.viewerHitTestPose.positionIndices[1]] = hitTestPose.transform.position.y + Math.abs(hitTestPose.transform.position.y - hitTestPoseBase.transform.position.y); // XRHitPoseData.position[1]
            HEAPF32[xrData.viewerHitTestPose.positionIndices[2]] = -hitTestPose.transform.position.z; // XRHitPoseData.position[2]
            HEAPF32[xrData.viewerHitTestPose.rotationIndices[0]] = -hitTestPose.transform.orientation.x; // XRHitPoseData.rotation[0]
            HEAPF32[xrData.viewerHitTestPose.rotationIndices[1]] = -hitTestPose.transform.orientation.y; // XRHitPoseData.rotation[1]
            HEAPF32[xrData.viewerHitTestPose.rotationIndices[2]] = hitTestPose.transform.orientation.z; // XRHitPoseData.rotation[2]
            HEAPF32[xrData.viewerHitTestPose.rotationIndices[3]] = hitTestPose.transform.orientation.w; // XRHitPoseData.rotation[3]
          } else {
            HEAPF32[xrData.viewerHitTestPose.availableIndex] = 0; // XRHitPoseData.available
          }
        }
    
        if (xrData.controllerA.updatedProfiles == 1 || xrData.controllerB.updatedProfiles == 1)
        {
          var inputProfiles = {};
          inputProfiles.controller1 = xrData.controllerA.profiles;
          inputProfiles.controller2 = xrData.controllerB.profiles;
          if (xrData.controllerA.updatedProfiles == 1)
          {
            xrData.controllerA.updatedProfiles = 2;
          }
          if (xrData.controllerB.updatedProfiles == 1)
          {
            xrData.controllerB.updatedProfiles = 2;
          }
          this.gameModule.WebXR.OnInputProfiles(JSON.stringify(inputProfiles));
        }
        
        // Unity gets the eye size from the first sub image. Without one after about 90 frames,
        // the layer texture size is used.
        if (!this.didNotifyUnity && this.isWebGPUMode &&
            (this.xrSubImages[0] || ++this.xrNotifyWaitFrames > 90))
        {
          this.notifyUnityWebGPU(session, pose);
        }

        if (!this.didNotifyUnity && !this.isWebGPUMode)
        {
          var eyeCount = 1;
          var leftRect = {
            x:0,
            y:0,
            w:1,
            h:1
          }
          var rightRect = {
            x:0.5,
            y:0,
            w:0.5,
            h:1
          }
          for (var i = 0; i < pose.views.length; i++) {
            var view = pose.views[i];
            var viewport = session.renderState.baseLayer.getViewport(view);
            if (view.eye === 'left') {
              if (viewport) {
                leftRect.x = (viewport.x / glLayer.framebufferWidth) * (glLayer.framebufferWidth / this.canvas.width);
                leftRect.y = (viewport.y / glLayer.framebufferHeight) * (glLayer.framebufferHeight / this.canvas.height);
                leftRect.w = (viewport.width / glLayer.framebufferWidth) * (glLayer.framebufferWidth / this.canvas.width);
                leftRect.h = (viewport.height / glLayer.framebufferHeight) * (glLayer.framebufferHeight / this.canvas.height);
                HEAPF32[Module.XRSharedArrayOffset + 46] = viewport.width;
                HEAPF32[Module.XRSharedArrayOffset + 47] = viewport.height;
                HEAPF32[Module.XRSharedArrayOffset + 48] = viewport.x;
                HEAPF32[Module.XRSharedArrayOffset + 49] = viewport.y;
              }
            } else if (view.eye === 'right' && viewport.width != 0 && viewport.height != 0 && viewport.x != 0) { // Ugly hack for iOS Mozilla WebXR Viewer
              eyeCount = 2;
              if (viewport) {
                rightRect.x = (viewport.x / glLayer.framebufferWidth) * (glLayer.framebufferWidth / this.canvas.width);
                rightRect.y = (viewport.y / glLayer.framebufferHeight) * (glLayer.framebufferHeight / this.canvas.height);
                rightRect.w = (viewport.width / glLayer.framebufferWidth) * (glLayer.framebufferWidth / this.canvas.width);
                rightRect.h = (viewport.height / glLayer.framebufferHeight) * (glLayer.framebufferHeight / this.canvas.height);
                HEAPF32[Module.XRSharedArrayOffset + 50] = viewport.width;
                HEAPF32[Module.XRSharedArrayOffset + 51] = viewport.height;
                HEAPF32[Module.XRSharedArrayOffset + 52] = viewport.x;
                HEAPF32[Module.XRSharedArrayOffset + 53] = viewport.y;
              }
            }
          }
          HEAPF32[Module.XRSharedArrayOffset + 54] = eyeCount;
          HEAPF32[Module.XRSharedArrayOffset + 55] = session.isAR ? 1 : 0;
          HEAPF32[Module.XRSharedArrayOffset + 56] = glLayer.framebufferWidth;
          HEAPF32[Module.XRSharedArrayOffset + 57] = glLayer.framebufferHeight;
          if (session.isAR)
          {
            this.gameModule.WebXR.OnStartAR(eyeCount, leftRect, rightRect);
          } else {
            this.gameModule.WebXR.OnStartVR(eyeCount, leftRect, rightRect);
          }
          this.gameModule.WebXR.OnVisibilityChange(session.visibilityState);
          this.didNotifyUnity = true;
        }
        return this.didNotifyUnity;
      }

      function initWebXRManager () {
        var xrManager = window.xrManager = new XRManager();
        return xrManager;
      }
    
      function init() {
        if (typeof(navigator.xr) == 'undefined') {
          var script = document.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/npm/webxr-polyfill@latest/build/webxr-polyfill.js';
          document.getElementsByTagName('head')[0].appendChild(script);
    
          script.addEventListener('load', function () {
            initWebXRManager();
          });
    
          script.addEventListener('error', function (err) {
            console.warn('Could not load the WebXR Polyfill script:', err);
          });
        }
        else
        {
          initWebXRManager();
        }
      }

      init();
    })();

}, 0);

Module['WebXR'].GetBrowserObject = function () {
  if (typeof Browser !== 'undefined' && Browser.mainLoop) {
    return Browser;
  }
  MainLoop.mainLoop = MainLoop;
  return MainLoop;
}

Module['WebXR'].GetJSEventsObject = function () {
  return JSEvents;
}

Module['WebXR'].OnStartAR = function (views_count, left_rect, right_rect) {
  Module.WebXR.isInXR = true;
  Module.dynCall_viffffffff(Module.WebXR.onStartARPtr, views_count,
                          left_rect.x, left_rect.y, left_rect.w, left_rect.h,
                          right_rect.x, right_rect.y, right_rect.w, right_rect.h);
}

Module['WebXR'].OnStartVR = function (views_count, left_rect, right_rect) {
  Module.WebXR.isInXR = true;
  Module.dynCall_viffffffff(Module.WebXR.onStartVRPtr, views_count,
                          left_rect.x, left_rect.y, left_rect.w, left_rect.h,
                          right_rect.x, right_rect.y, right_rect.w, right_rect.h);
}

Module['WebXR'].OnVisibilityChange = function (visibility_state) {
  var visibility_state_int = 0;
  if (visibility_state == "visible-blurred") {
    visibility_state_int = 1;
  } else if (visibility_state == "hidden") {
    visibility_state_int = 2;
  }
  Module.dynCall_vi(Module.WebXR.onVisibilityChangePtr, visibility_state_int);
}

Module['WebXR'].OnEndXR = function () {
  Module.WebXR.isInXR = false;
  Module.dynCall_v(Module.WebXR.onEndXRPtr);
}

Module['WebXR'].OnXRCapabilities = function (isARSupported, isVRSupported) {
  Module.dynCall_vii(Module.WebXR.onXRCapabilitiesPtr, isARSupported, isVRSupported);
}

Module['WebXR'].OnInputProfiles = function (input_profiles) {
  var strBufferSize = lengthBytesUTF8(input_profiles) + 1;
  var strBuffer = _malloc(strBufferSize);
  stringToUTF8(input_profiles, strBuffer, strBufferSize);
  Module.dynCall_vi(Module.WebXR.onInputProfilesPtr, strBuffer);
  _free(strBuffer);
}
