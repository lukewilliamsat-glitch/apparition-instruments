# Apparition Instruments · website R250

This directory contains the public files changed since R245 and a local recovery script. The release archive stays with the operator. The default branch and hosting workflows are independent.

Run the following from this directory with a verified R245 archive and a new output directory.

```sh
python3 -B recover.py /path/to/Apparition-Release-245.zip ./restored-R250
```

The script checks all input files, applies 65 changes and reads the output back. It makes no network requests. The expected SHA-256 fingerprint of the resulting website is `032c06874f7546d1442affb193218010b325e92258845341e05c73b33b4cd567`.
