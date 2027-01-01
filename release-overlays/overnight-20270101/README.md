# Apparition Instruments · website R261

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R261
```

The script checks all input files, applies 111 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `4ce357a2f7fa116a9b8d309c958ad4bb97534d259dd2403e133f598943163dc7`.
