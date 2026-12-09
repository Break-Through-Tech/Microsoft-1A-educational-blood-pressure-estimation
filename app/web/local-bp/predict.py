
# Runs in Pyodide on the visitor's device.
from math import gcd
from scipy.signal import resample_poly


def uploaded_waveform(samples, sample_rate):
    if type(sample_rate) is not int or not 25 <= sample_rate <= 1000:
        raise ValueError("Enter a whole-number sample rate between 25 and 1,000 Hz.")
    raw = np.asarray(samples, dtype=np.float64)
    if raw.shape != (30 * sample_rate,) or not np.isfinite(raw).all():
        raise ValueError("Choose a CSV with at least 30 seconds of valid PPG readings.")
    if sample_rate != FS:
        divisor = gcd(FS, sample_rate)
        raw = resample_poly(raw, FS // divisor, sample_rate // divisor, padtype="line")
    if not np.isfinite(raw).all() or np.std(raw) < 0.001:
        raise ValueError("The PPG signal is too flat. Try another recording.")
    in_band = inband_power_ratio(raw[None])[0]
    if not np.isfinite(in_band) or in_band < 0.6:
        raise ValueError("The PPG signal is too noisy. Try another recording.")
    return raw.astype(np.float32)


def face_waveform(samples):
    samples = np.asarray(samples, dtype=np.float32)
    if samples.shape != (751,) or not np.isfinite(samples).all():
        raise ValueError("Please capture a full face scan.")
    spread = float(np.percentile(samples, 95) - np.percentile(samples, 5))
    if spread <= 1e-8:
        raise ValueError("The camera did not capture a pulse. Try another scan.")
    # FacePhys returns a relative BVP, so use a documented fixed optical scale.
    # This adapter is experimental and does not calibrate camera PPG to clinical PPG.
    normalized = 0.5 + 0.1 * (samples - np.median(samples)) / spread
    return np.interp(np.arange(3750) / 125, np.arange(751) / 25, normalized).astype(np.float32)


def local_pressure(samples, exported, sample_rate=None):
    if sample_rate is None:
        raw = face_waveform(samples)
        retry = "Please try a clearer scan."
    else:
        raw = uploaded_waveform(samples, sample_rate)
        retry = "Could not estimate blood pressure from this waveform. Try another recording."
    try:
        frame = extract_inputs(raw, globals())
    except ValueError as error:
        if sample_rate is None:
            raise
        raise ValueError(retry) from error
    values = frame[exported["columns"]].to_numpy(dtype=np.float32)[0]
    if not np.isfinite(values).all():
        raise ValueError(retry)
    results = []
    for model in exported["models"]:
        score = np.float32(model["base"])
        for tree in model["trees"]:
            node = 0
            while tree["left_children"][node] != -1:
                feature = tree["split_indices"][node]
                threshold = np.float32(tree["split_conditions"][node])
                node = tree["left_children"][node] if values[feature] < threshold else tree["right_children"][node]
            score = np.float32(score + np.float32(tree["split_conditions"][node]))
        results.append(round(float(score)))
    if results[0] <= results[1]:
        raise ValueError(retry)
    return json.dumps({"sbp": results[0], "dbp": results[1]})
