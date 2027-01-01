# Apparition Instruments · website R263

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R263
```

The script checks all input files, applies 162 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `4e2ca174d45c6bbbed1ab5166d66dc36dd55828adb19d9144ffe2ae9a4a28db3`.
