// A classic worker lets the MediaPipe WASM loader call importScripts.
const base = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
let tracker;
self.onmessage = async ({data}) => {
    try {
        if (data.players) {
            const {FilesetResolver, PoseLandmarker} = await import(`${base}/vision_bundle.mjs`);
            const files = await FilesetResolver.forVisionTasks(`${base}/wasm`);
            const create = delegate => PoseLandmarker.createFromOptions(files, {
                baseOptions: {modelAssetPath: data.model ?? new URL("pose_landmarker_lite.task",location.href).href, delegate},
                runningMode: "VIDEO", numPoses: data.players
            });
            let delegate = data.delegate;
            try {
                tracker = await create(delegate);
            } catch (error) {
                if (delegate === "CPU") throw error;
                console.warn("GPU unavailable, retrying on CPU", error);
                delegate = "CPU";
                tracker = await create(delegate);
            }
            postMessage({delegate});
        } else {
            const result = tracker.detectForVideo(data.frame, data.ms);
            postMessage({poses: result.landmarks, ms: data.ms});
        }
    } catch (error) {
        postMessage({error: String(error)});
    } finally {
        data.frame?.close();
    }
};
