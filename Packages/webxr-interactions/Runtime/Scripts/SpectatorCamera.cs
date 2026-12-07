using UnityEngine;
using UnityEngine.Rendering;

namespace WebXR.Interactions
{
  /// <summary>
  /// Controls the Spectator Camera, enable render it when in XR mode.
  /// Notice that the Depth of the attached Camera should be higher than the other cameras on the scene.
  /// </summary>
  [RequireComponent(typeof(Camera))]
  public class SpectatorCamera : MonoBehaviour
  {
    private Camera _camera;
    [SerializeField]
    private bool enableInXR = false;
    private WebXRState currentXRState = WebXRState.NORMAL;

    private void Awake()
    {
      _camera = GetComponent<Camera>();
    }

    private void OnEnable()
    {
      WebXRManager.OnXRChange += HandleOnXRChange;
      currentXRState = WebXRManager.Instance.XRState;
      TryUpdateCameraState();
      RenderPipelineManager.beginCameraRendering += OnBeginCameraRendering;
    }

    private void OnDisable()
    {
      WebXRManager.OnXRChange -= HandleOnXRChange;
      RenderPipelineManager.beginCameraRendering -= OnBeginCameraRendering;
    }

    void OnBeginCameraRendering(ScriptableRenderContext context, Camera camera)
    {
      if (camera == _camera)
      {
        WebXRManager.Instance.PreRenderSpectatorCamera();
      }
    }

    private void OnPreRender()
    {
      WebXRManager.Instance.PreRenderSpectatorCamera();
    }

    private void HandleOnXRChange(WebXRState state, int viewsCount, Rect leftRect, Rect rightRect)
    {
      currentXRState = state;
      TryUpdateCameraState();
    }

    private void TryUpdateCameraState()
    {
      bool newState = enableInXR && currentXRState != WebXRState.NORMAL && IsSupportedInXR();
      if (_camera.enabled != newState)
      {
        _camera.enabled = newState;
      }
    }

    // In WebGPU builds the canvas is the source of the headset image, so the camera would replace it.
    private static bool IsSupportedInXR()
    {
#if UNITY_6000_0_OR_NEWER
      return SystemInfo.graphicsDeviceType != GraphicsDeviceType.WebGPU;
#else
      return true;
#endif
    }

    public void EnableCameraInXR(bool value)
    {
      enableInXR = value;
      TryUpdateCameraState();
    }
  }
}
