"""Versions of the takes for the second test (docs/research/prereg-band-check-2.md), for bench/bandheard/run.sh: those of make.py and
two mobile phone codecs. The encoders are in Ubuntu's libavcodec-extra."""

import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make as M  # noqa: E402

NB = ["-c:a", "libopencore_amrnb", "-b:a", "12.2k"]
WB = ["-c:a", "libvo_amrwbenc", "-b:a", "12.65k"]
CODECS = ["AMR phone", "AMR wideband phone"]
first = M.variants


def variants(x, rate, take):
    out = first(x, rate, take)
    out[CODECS[0]] = M.coded(x, rate, NB, "amr", 8000)
    out[CODECS[1]] = M.coded(x, rate, WB, "amr", 16000)
    return out


if __name__ == "__main__":
    M.variants = variants
    M.V.main(M.with_features)
