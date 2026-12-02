"""Produce a small technical audition reel and per-clip decoded measurements.
This does not claim subjective listening or semantic recognition."""
import json, sys
from pathlib import Path
import numpy as np
from scipy.io import wavfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'audio'))
import soundbank as bank
def main():
    dest=Path(sys.argv[1]);dest.mkdir(parents=True,exist_ok=True)
    rows=[];parts=[];offset=0
    for name,meta in sorted(bank.catalog().items()):
        if not name.startswith('cc0_'):continue
        raw=bank.make('sample:'+name);x,trim=bank.curated_sample('sample:'+name)
        peak=float(np.abs(x).max());rms=float(np.sqrt(np.mean(x.astype(np.float64)**2)))
        segment=(x*(.707/max(peak,1e-9))).astype(np.float32)
        rows.append({'id':name,'source_file':meta['original_filename'],'sha256':meta['sha256'],'material':meta['material'],'triggers':meta['triggers'],
            'duration_s':len(raw)/48000,'trim_samples':trim,'source_peak_dbfs':20*np.log10(peak),'source_rms_dbfs':20*np.log10(rms),
            'audition_start_s':offset/48000,'audition_end_s':(offset+len(segment))/48000,'decode':'PASS','listening_review':'PENDING_HUMAN_LISTENING'})
        parts.extend([segment,np.zeros((24000,2),np.float32)]);offset+=len(segment)+24000
        wavfile.write(dest/(name+'.wav'),48000,segment)
    wavfile.write(dest/'curated-audition.wav',48000,np.concatenate(parts))
    (dest/'curated-audition.json').write_text(json.dumps(rows,indent=2,allow_nan=False)+'\n')
    print('PASS decoded curated clips:',len(rows),'(subjective listening pending)')
if __name__=='__main__':main()
