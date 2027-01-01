# Apparition Instruments · website R249

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R249
```

The script checks all input files, applies 29 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `05ffbe05a9c497e933fb5cc3a81b9527d41dae4629f94a1720bda253b5b84bfa`.
