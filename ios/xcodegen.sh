#!/bin/sh
# Installe XcodeGen (version et empreinte fixées) puis crée le projet Xcode.
set -e
D=$(mktemp -d)
curl -sSLf -o "$D/x.zip" https://github.com/yonaskolb/XcodeGen/releases/download/2.44.1/xcodegen.zip
echo "a2e905fb68446e9bb4008cdfe2e13e3f176d0cbcca828b71770f8e53fca91b73  $D/x.zip" | shasum -a 256 -c -
unzip -q "$D/x.zip" -d "$D"
"$D/xcodegen/bin/xcodegen"
