/** Ouvre la caméra ARRIÈRE sur mobile, avec repli progressif si le
 *  navigateur/refuse la contrainte `exact`. Utilisé par tous les scanners. */
export async function openRearCamera(width = 1280): Promise<MediaStream> {
  const getUserMedia = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
  if (!getUserMedia) throw new Error("Caméra indisponible sur ce navigateur");

  const attempts: MediaStreamConstraints[] = [
    { video: { facingMode: { exact: "environment" }, width: { ideal: width } }, audio: false },
    { video: { facingMode: "environment", width: { ideal: width } }, audio: false },
    { video: { width: { ideal: width } }, audio: false },
  ];

  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      return await getUserMedia(constraints);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Caméra refusée");
}
