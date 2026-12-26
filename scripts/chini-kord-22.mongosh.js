(async () => {
  const products = db.getCollection('products')
  // Exported ID, slug and list prices for grades 1 and 2
  const rows = [
    ["6b2d2772d91934a1d20b2214","chini-kord-alpen-toilet",27619600,25962200],
    ["6b2d27c8d91934a1d20b2216","chini-kord-consept-toilet",23241200,21846800],
    ["6b2d2b7ed91934a1d20b2218","chini-kord-linda-toilet",26389500,24805800],
    ["6b2d2bfdd91934a1d20b221a","chini-kord-magnolia-toilet",26913300,25298200],
    ["6b2d2c3bd91934a1d20b221c","chini-kord-veronia-toilet",28139500,26451400],
    ["6b2d2cbed91934a1d20b221e","chini-kord-rivera-wall-hung-toilet",21390200,20106700],
    ["6b2d32e9d91934a1d20b2222","chini-kord-fittonia-wall-hung-toilet",19518100,18347300],
    ["6b2d352cd91934a1d20b2224","chini-kord-linda-wall-hung-toilet",21376000,20093700],
    ["6b2d359ad91934a1d20b2226","chini-kord-veronia-wall-hung-toilet",20904100,19649400],
    ["6b2d35e9d91934a1d20b2228","chini-kord-arta-wall-hung-toilet",20814200,19565600],
    ["6b2d365ad91934a1d20b222a","chini-kord-concept-wall-hung-toilet",24523700,23052100],
    ["6b2d36a8d91934a1d20b222c","chini-kord-anthurium-toilet",31079500,29214730],
    ["6b2d3f43d91934a1d20b223a","chini-kord-adonis-toilet",22250200,20914900],
    ["6b2d49e0d91934a1d20b2244","chini-kord-avisa-toilet",0,0],
    ["6b2d4a76d91934a1d20b2246","chini-kord-avina-toilet",30311500,28492700],
    ["6b2d4ad4d91934a1d20b2248","chini-kord-floria-toilet",29098600,27352900],
    ["6b2d4b4fd91934a1d20b224a","chini-kord-daphne-toilet",0,0],
    ["6b2d4ba3d91934a1d20b224c","chini-kord-tavoos-toilet",23433900,22027700],
    // Factory prices in toman, 1405/10/01. No additional tax.
    ["6b2d4ec7d91934a1d20b224e","chini-kord-luisa-toilet",21030400,19768700],
    ["6b2d4f95d91934a1d20b2250","chini-kord-helena-toilet",20904700,19650100],
    ["6b2d532bd91934a1d20b2252","chini-kord-valeria-toilet",28310600,26611964],
    ["6b2d536ed91934a1d20b2254","chini-kord-victoria-toilet",28714300,26991600]
  ]
  const labels = ['درجه ۱', 'درجه ۲']
  const ids = rows.map(([id]) => ObjectId(id))
  const query = { _id: { $in: ids }, brand: 'چینی کرد' }
  const docs = await products.find(query).toArray()
  if (docs.length !== 22) throw Error('Expected 22 products. Check selected database.')
  const operations = rows.map(([id, slug, ...lists]) => {
    const d = docs.find(x => x.slug === slug)
    const blocked = /^chini-kord-(avisa|daphne)-toilet$/.test(slug)
    // Accept the original zero prices or the updated prices on repeat runs.
    const expected = slug === 'chini-kord-luisa-toilet' && d?.listPrice === 0
      ? [0, 0] : lists
    const image = '/images/' + slug + '.webp'
    if (!d || d._id.toString() !== id || d.images[0] !== image ||
        d.variants.length !== 2 || d.listPrice !== expected[0] ||
        !d.features?.length || !d.description ||
        (d.gradePrices && d.gradePrices.length !== 2) ||
        (blocked && d.price !== 0)) throw Error('Check document ' + slug)
    const gradePrices = labels.map((grade, i) => {
      const listPrice = lists[i]
      const v = d.variants[i]
      const g = d.gradePrices?.[i]
      if (v.grade !== String(i+1) || v.listPrice !== expected[i] ||
          (g && (g.grade !== grade || g.listPrice !== expected[i])) ||
          (blocked ? listPrice !== 0 || v.price || g?.price : listPrice <= 0))
        throw Error('Check grade prices ' + slug)
      return { grade, listPrice, price: Math.round(listPrice * 82 / 100), discountPercent: 18 }
    })
    const variants = gradePrices.map(({ grade, ...prices }, i) => ({
      ...d.variants[i], color: grade, ...prices, image, usesProductStock: false,
      countInStock: blocked ? 0 : d.variants[i].countInStock
    }))
    const bullets = d.features.slice(0, 7).map(f => '• ' + f).join('\n')
    const description = d.description.endsWith(bullets) ? d.description : d.description + '\n\n' + bullets
    const changes = { variants, gradePrices, description, price: variants[0].price,
      listPrice: lists[0], discountPercent: 18 }
    if (blocked) changes.countInStock = 0
    const filter = { _id: d._id, slug, brand: d.brand, features: d.features,
      images: d.images, variants: d.variants, gradePrices: d.gradePrices ?? { $exists: false },
      description: d.description, price: d.price, listPrice: d.listPrice, countInStock: d.countInStock }
    return { updateOne: { filter, update: { $set: changes }, upsert: false } }
  })
  const result = await products.bulkWrite(operations, { ordered: true })
  if (result.matchedCount !== 22) throw Error('Concurrent changes. Some writes may have succeeded. Check products.')
  const after = await products.find(query).toArray()
  for (const {updateOne: op} of operations) {
    const doc = after.find(x => x.slug === op.filter.slug)
    for (const [key, value] of Object.entries(op.update.$set))
      if (JSON.stringify(doc?.[key]) !== JSON.stringify(value)) throw Error('Verify ' + op.filter.slug + ' ' + key)
  }
  return { verified: 22, modified: result.modifiedCount, unavailable: after.filter(x => !x.countInStock).map(x => x.slug) }
})()
