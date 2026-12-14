"""Offline audio-derived chart candidate. Never changes the live chart or audio."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path
import numpy as np
import imageio_ffmpeg

RATE = 22050
FFT = 1024
HOP = 220
DIFFICULTIES = {"EASY": (330, 3, 0.65), "NORMAL": (185, 4, 0.35), "HARD": (125, 6, 0.0)}

def detect(samples):
    # Centered frames, spectral whitening, per-band positive flux and local adaptive peak picking.
    padded = np.pad(samples, (FFT // 2, FFT // 2))
    frames = np.lib.stride_tricks.sliding_window_view(padded, FFT)[::HOP]
    spectra = np.abs(np.fft.rfft(frames * np.hanning(FFT), axis=1))
    freq = np.fft.rfftfreq(FFT, 1 / RATE)
    bands = [(55, 200), (200, 1200), (1200, 8000)]
    flux = []
    for low, high in bands:
        band = spectra[:, (freq >= low) & (freq < high)]
        reference = np.maximum(np.quantile(band, .80, axis=0), 1e-5)
        compressed = np.log1p(band / reference)
        positive = np.maximum(0, np.diff(compressed, axis=0, prepend=compressed[:1]))
        raw = positive.mean(axis=1)
        flux.append(raw / max(np.quantile(raw, .90), 1e-6))
    flux = np.array(flux).T
    signal = np.average(flux, axis=1, weights=[.95, 1.15, 1.0])
    # A transient must exceed its surrounding local baseline, not just be loud.
    local = np.lib.stride_tricks.sliding_window_view(np.pad(signal, (75,75), mode="edge"),151)
    floor = np.median(local, axis=1)
    mad = np.median(np.abs(local-floor[:,None]), axis=1)
    prominence = signal-floor
    threshold = np.maximum(.14, 1.6*mad)
    peaks = []
    for i in range(2, len(signal)-2):
        if prominence[i] < threshold[i] or signal[i] < .20 or signal[i] < max(signal[i-2:i+3]):
            continue
        # The difference of centered windows rises just before the transient; correction
        # is measured on deterministic click fixtures below, not from nominal BPM.
        time = round(i*HOP*1000/RATE + 10)
        if time < 100 or time >= len(samples)*1000/RATE-250:
            continue
        peaks.append((time, float(prominence[i]), int(np.argmax(flux[i]))))
    # Non-max suppression suppresses repeated detections of one physical attack.
    selected = []
    for peak in sorted(peaks,key=lambda p:(-p[1],p[0])):
        if all(abs(peak[0]-p[0])>=65 for p in selected):
            selected.append(peak)
    return sorted(selected)

def build_chart(peaks, difficulty):
    gap,cap,quantile = DIFFICULTIES[difficulty]
    if not peaks:
        return []
    cutoff = float(np.quantile([p[1] for p in peaks],quantile))
    # Select salient attacks first, then preserve chronological order. Never invent
    # a tap between detected transients. A candidate is not a human-authored chart.
    chosen=[]
    for p in sorted(peaks,key=lambda p:(-p[1],p[0])):
        if p[1]<cutoff or any(abs(p[0]-q[0])<gap for q in chosen):
            continue
        trial=sorted([q[0] for q in chosen if abs(q[0]-p[0])<1000]+[p[0]])
        if any(sum(t<=v<t+1000 for v in trial)>cap for t in trial):
            continue
        chosen.append(p)
    last=[-100000]*3
    out=[]
    for time,strength,preferred in sorted(chosen):
        legal=[lane for lane in range(3) if time-last[lane]>=260]
        if not legal:
            continue
        # Spectral band is the preferred lane, but avoid an impossible same-lane
        # repeat during dense passages.
        lane=preferred if preferred in legal else min(legal,key=lambda l:(last[l],abs(l-preferred),l))
        last[lane]=time
        out.append({"id":len(out),"time":time,"lane":lane})
    return out

def verify(chart,difficulty,peaks):
    gap,cap,_=DIFFICULTIES[difficulty]
    times=[n["time"] for n in chart]
    source={p[0] for p in peaks}
    assert chart and all(t in source for t in times)
    assert all(b-a>=gap for a,b in zip(times,times[1:]))
    assert all(sum(t<=v<t+1000 for v in times)<=cap for t in times)
    for lane in range(3):
        lane_times=[n["time"] for n in chart if n["lane"]==lane]
        assert all(b-a>=260 for a,b in zip(lane_times,lane_times[1:]))
    assert [n["id"] for n in chart]==list(range(len(chart)))

def self_test():
    rng=np.random.default_rng(71)
    samples=np.zeros(RATE*8)
    clicks=[500,1000,1500,2200,2800,3400,4100,4800,5500,6200,6900]
    for ms in clicks:
        start=round(ms*RATE/1000)
        samples[start:start+300]=rng.normal(0,.1,300)*np.exp(-np.arange(300)/60)
    peaks=detect(samples)
    errors=[min(abs(p[0]-t) for p in peaks) for t in clicks]
    assert max(errors)<=30, errors
    assert len(peaks)<=len(clicks)*2, peaks
    for difficulty in DIFFICULTIES:
        verify(build_chart(peaks,difficulty),difficulty,peaks)
    silence=detect(np.zeros(RATE*2))
    assert not silence,silence
    print("SYNTHETIC_ONSET_TEST",json.dumps({"events":len(clicks),"detected":len(peaks),"max_error_ms":max(errors),"median_error_ms":float(np.median(errors))}))

def metrics(notes,peaks):
    attacks=np.array([p[0] for p in peaks])
    distances=[int(np.min(np.abs(attacks-n["time"]))) for n in notes]
    return {"notes":len(notes),"median_nearest_transient_ms":float(np.median(distances)),"p95_nearest_transient_ms":float(np.quantile(distances,.95)),"within_30ms":sum(d<=30 for d in distances)}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--audio",type=Path)
    parser.add_argument("--baseline",type=Path)
    parser.add_argument("--output",type=Path)
    args=parser.parse_args()
    self_test()
    if not args.audio:
        return
    raw=subprocess.check_output([imageio_ffmpeg.get_ffmpeg_exe(),"-v","error","-i",str(args.audio),"-ac","1","-ar",str(RATE),"-f","f32le","-"])
    samples=np.frombuffer(raw,dtype="<f4")
    assert len(samples)>RATE*60, "Missing or truncated production recording"
    peaks=detect(samples)
    assert len(peaks)>150, "Insufficient detected attacks"
    charts={d:build_chart(peaks,d) for d in DIFFICULTIES}
    assert len(charts["EASY"])<len(charts["NORMAL"])<len(charts["HARD"])
    for difficulty,chart in charts.items():
        verify(chart,difficulty,peaks)
    metadata={"sha256":hashlib.sha256(args.audio.read_bytes()).hexdigest(),"duration_ms":round(len(samples)*1000/RATE),"detected_attacks":len(peaks),"candidate":{d:metrics(c,peaks) for d,c in charts.items()}}
    if args.baseline:
        old=json.loads(args.baseline.read_text())
        metadata["v5_baseline"]={d:metrics(c,peaks) for d,c in old.items()}
    result={"metadata":metadata,"charts":charts}
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(result,separators=(",",":"))+"\n")
    print("FIRE_FLAMES_ANALYSIS",json.dumps(metadata,separators=(",",":")))
    # Candidate data is compact chart metadata, not the audio; split into bounded
    # log lines so recovery does not depend on Actions artifact storage capacity.
    for difficulty,chart in charts.items():
        for start in range(0,len(chart),150):
            print("FIRE_FLAMES_CHART",difficulty,start,json.dumps([[n["time"],n["lane"]] for n in chart[start:start+150]],separators=(",",":")))

if __name__=="__main__":
    main()
