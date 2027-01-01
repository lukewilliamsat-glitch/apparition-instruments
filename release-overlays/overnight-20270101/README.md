# Apparition Instruments · website R259

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R259
```

The script checks all input files, applies 108 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `8cf08011e269079df3b70d252dba48710906432b2e2bab99ca1818a0d3200655`.
