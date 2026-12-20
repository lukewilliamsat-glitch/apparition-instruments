// Scoped to wiring-generator on the private bench. The renderer needs no
// catalogue, prices or basket. Fail closed if someone requests kit conversion here.
function unavailable(){throw Error('Use the public builder for kit conversion.')}
export {unavailable as normaliseKit,unavailable as configurationFromURL,unavailable as toneCaps,
 unavailable as builderURL,unavailable as generatorCapValue,unavailable as generatorBleedValue};
export const lesPaul=Object.freeze({});
