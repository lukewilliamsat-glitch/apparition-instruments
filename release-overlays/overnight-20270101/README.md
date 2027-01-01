# Apparition Instruments · website R265

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R265
```

The script checks all input files, applies 212 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `dd19ea441b6fa71327c83a1be10e11eb6fa88b91958099abc56669502b7431f7`.
