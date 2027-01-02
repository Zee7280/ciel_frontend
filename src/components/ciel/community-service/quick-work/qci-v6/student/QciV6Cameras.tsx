"use client";

/**
 * QCI v6 cameras, live in the page:
 * - QrCamera: the rear camera reads QR codes (native BarcodeDetector where the phone has it, jsQR otherwise).
 * - SelfieCamera: the front camera takes a square, mirrored ~480 px snapshot. No gallery.
 * Each starts when mounted and releases the camera when unmounted.
 */
import { useEffect, useRef, useState } from "react";
import { hexOf } from "./qciV6StudentUtil";

export type CameraFailure = "denied" | "none" | "busy";

function failureOf(e: unknown): CameraFailure {
    const name = e && typeof e === "object" && "name" in e ? String((e as { name?: unknown }).name) : "";
    if (name === "NotAllowedError" || name === "SecurityError") return "denied";
    if (name === "NotReadableError" || name === "AbortError") return "busy";
    return "none";
}

export function cameraFailureText(kind: CameraFailure): string {
    return kind === "denied"
        ? "Camera permission was refused. Allow the camera for this site in your browser settings, then try again."
        : kind === "busy"
          ? "The camera is busy in another app. Close it and try again."
          : "No camera found on this device.";
}

export function hasCameraApi(): boolean {
    return typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
}

type Detector = { detect: (src: CanvasImageSource) => Promise<Array<{ rawValue: string }>> };
type JsQr = (data: Uint8ClampedArray, w: number, h: number, o?: { inversionAttempts?: "dontInvert" | "onlyInvert" | "attemptBoth" | "invertFirst" }) => { data: string } | null;

async function nativeDetector(): Promise<Detector | null> {
    const BD = (globalThis as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
    if (!BD) return null;
    try {
        const formats = BD.getSupportedFormats ? await BD.getSupportedFormats() : ["qr_code"];
        return formats.includes("qr_code") ? new BD({ formats: ["qr_code"] }) : null;
    } catch {
        return null;
    }
}

/** Rear camera; calls `onText` with every QR text it reads (about seven times a second). */
export function QrCamera({ onText, onFail }: { onText: (text: string) => void; onFail: (kind: CameraFailure) => void }) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const textRef = useRef(onText);
    const failRef = useRef(onFail);
    useEffect(() => {
        textRef.current = onText;
        failRef.current = onFail;
    }, [onText, onFail]);

    useEffect(() => {
        let stream: MediaStream | null = null;
        let raf = 0;
        let alive = true;
        let busy = false;
        (async () => {
            if (!hasCameraApi()) {
                failRef.current("none");
                return;
            }
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
            } catch (e) {
                if (alive) failRef.current(failureOf(e));
                return;
            }
            if (!alive) {
                stream.getTracks().forEach((t) => t.stop());
                return;
            }
            const v = videoRef.current;
            if (!v) return;
            v.srcObject = stream;
            try {
                await v.play();
            } catch {
                /* autoplay is allowed for muted inline video; keep going */
            }
            const native = await nativeDetector();
            const jsqr: JsQr | null = native ? null : ((await import("jsqr")).default as unknown as JsQr);
            const cv = document.createElement("canvas");
            const ctx = cv.getContext("2d", { willReadFrequently: true });
            let t0 = 0;
            const loop = (t: number) => {
                if (!alive) return;
                raf = requestAnimationFrame(loop);
                if (busy || t - t0 < 140 || !v.videoWidth) return;
                t0 = t;
                if (native) {
                    busy = true;
                    native
                        .detect(v)
                        .then((codes) => {
                            const hit = codes.find((c) => c.rawValue);
                            if (alive && hit) textRef.current(hit.rawValue);
                        })
                        .catch(() => undefined)
                        .finally(() => {
                            busy = false;
                        });
                    return;
                }
                if (!ctx || !jsqr) return;
                const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
                cv.width = Math.round(v.videoWidth * k);
                cv.height = Math.round(v.videoHeight * k);
                ctx.drawImage(v, 0, 0, cv.width, cv.height);
                const q = jsqr(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: "dontInvert" });
                if (q?.data) textRef.current(q.data);
            };
            raf = requestAnimationFrame(loop);
        })();
        return () => {
            alive = false;
            cancelAnimationFrame(raf);
            stream?.getTracks().forEach((t) => t.stop());
        };
    }, []);

    return (
        <div className="qv6s-cam">
            <video ref={videoRef} muted playsInline aria-label="Camera view" />
            <i aria-hidden="true" />
        </div>
    );
}

/** Front camera with a "Take photo" button; hands back a square JPEG. */
export function SelfieCamera({ onSnap, onFail }: { onSnap: (blob: Blob) => void; onFail: (kind: CameraFailure) => void }) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const failRef = useRef(onFail);
    const [ready, setReady] = useState(false);
    useEffect(() => {
        failRef.current = onFail;
    }, [onFail]);

    useEffect(() => {
        let alive = true;
        (async () => {
            if (!hasCameraApi()) {
                failRef.current("none");
                return;
            }
            try {
                const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
                if (!alive) {
                    s.getTracks().forEach((t) => t.stop());
                    return;
                }
                streamRef.current = s;
                const v = videoRef.current;
                if (!v) return;
                v.srcObject = s;
                try {
                    await v.play();
                } catch {
                    /* muted inline video */
                }
                if (alive) setReady(true);
            } catch (e) {
                if (alive) failRef.current(failureOf(e));
            }
        })();
        return () => {
            alive = false;
            streamRef.current?.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        };
    }, []);

    const snap = () => {
        const v = videoRef.current;
        if (!v || !v.videoWidth) return;
        const k = Math.min(v.videoWidth, v.videoHeight);
        const size = Math.min(480, k);
        const cv = document.createElement("canvas");
        cv.width = cv.height = size;
        const x = cv.getContext("2d");
        if (!x) return;
        x.translate(size, 0);
        x.scale(-1, 1);
        x.drawImage(v, (v.videoWidth - k) / 2, (v.videoHeight - k) / 2, k, k, 0, 0, size, size);
        cv.toBlob(
            (b) => {
                if (!b) return;
                streamRef.current?.getTracks().forEach((t) => t.stop());
                streamRef.current = null;
                onSnap(b);
            },
            "image/jpeg",
            0.85,
        );
    };

    return (
        <>
            <div className="qv6s-cam round">
                <video ref={videoRef} muted playsInline aria-label="Front camera" />
            </div>
            <div className="qv6s-center">
                <button type="button" className="btn" onClick={snap} disabled={!ready}>
                    {ready ? "Take photo" : "The camera is starting…"}
                </button>
            </div>
        </>
    );
}

/** SHA-256 of a picture's bytes (hex), for spotting one selfie used twice. */
export async function sha256Hex(blob: Blob): Promise<string> {
    const buf = await blob.arrayBuffer();
    return hexOf(await crypto.subtle.digest("SHA-256", buf));
}

/**
 * A photo from a file input (marshal photo, or a selfie on a device with no camera) as a JPEG no larger
 * than `max` px; `square` crops the centre like the live selfie.
 */
export function fileToJpeg(file: File, max: number, square: boolean): Promise<Blob> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            const w = img.naturalWidth;
            const h = img.naturalHeight;
            const k = Math.min(w, h);
            const sw = square ? k : w;
            const sh = square ? k : h;
            const scale = Math.min(1, max / Math.max(sw, sh));
            const cv = document.createElement("canvas");
            cv.width = Math.round(sw * scale);
            cv.height = Math.round(sh * scale);
            const x = cv.getContext("2d");
            if (!x) return reject(new Error("This photo could not be read. Take it again."));
            x.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
            cv.toBlob((b) => (b ? resolve(b) : reject(new Error("This photo could not be read. Take it again."))), "image/jpeg", 0.85);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("This photo could not be read. Take it again."));
        };
        img.src = url;
    });
}

/** The browser's location, or null if refused / unavailable (the server then flags the check-in). */
export function getGps(timeoutMs = 15000): Promise<{ lat: number; lng: number; accuracy?: number } | null> {
    return new Promise((resolve) => {
        if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
        let done = false;
        const t = window.setTimeout(() => {
            if (!done) {
                done = true;
                resolve(null);
            }
        }, timeoutMs + 1000);
        navigator.geolocation.getCurrentPosition(
            (p) => {
                if (done) return;
                done = true;
                window.clearTimeout(t);
                resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) });
            },
            () => {
                if (done) return;
                done = true;
                window.clearTimeout(t);
                resolve(null);
            },
            { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 },
        );
    });
}

/** Presign → PUT. Returns the S3 key the check-in / mark call needs. */
export async function uploadPhoto(presign: (b: { contentType: string; size: number }) => Promise<{ uploadUrl: string; key: string }>, blob: Blob): Promise<string> {
    const type = blob.type && /^image\/(jpeg|png|webp)$/.test(blob.type) ? blob.type : "image/jpeg";
    const up = await presign({ contentType: type, size: blob.size });
    let res: Response;
    try {
        res = await fetch(up.uploadUrl, { method: "PUT", headers: { "Content-Type": type }, body: blob });
    } catch {
        throw new Error("The photo did not upload. Check your connection and try again.");
    }
    if (!res.ok) throw new Error(`The photo did not upload (${res.status}). Try again.`);
    return up.key;
}
