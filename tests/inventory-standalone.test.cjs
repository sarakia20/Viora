const { test } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const { randomUUID } = require('node:crypto')
const { spawnSync } = require('node:child_process')
const load = require('./helpers/load-typescript.cjs')

test('standalone inventory and gateway recovery', { timeout: 180000 }, async t => {
  const db = await require('./helpers/standalone.cjs')(t)
  const pid = String((await db.db.admin().command({serverStatus:1})).pid)
  const Order = db.model('Order',load('lib/db/models/order.model.ts').default.schema,'orders')
  const Product = db.model('Product',load('lib/db/models/product.model.ts').default.schema,'products')
  const User = db.model('User',new mongoose.Schema({email:String}),'users')
  const user = await User.create({ email:'test@example.invalid' })
  const objectId = () => new mongoose.Types.ObjectId()
  const mocks = {
    './db/models/order.model':Order, './db/models/product.model':Product,
    '../db/models/order.model':Order,'../db/models/product.model':Product,
    '@/lib/db/models/order.model':Order, '../db/models/user.model':User,
    '@/lib/db':{connectToDatabase:async()=>db}, '../db':{connectToDatabase:async()=>db},
    '@/auth':{auth:async()=>({user:{id:user.id}})},
    '../auth-guard':{requireUser:async()=>({user:{id:user.id}}),requireAdmin:async()=>{}},
    './setting.actions':{getSetting:async()=>({availablePaymentMethods:[{name:'ZarinPal'}]})},
    'next/server':{NextResponse:{redirect:url=>String(url)}},'next/cache':{revalidatePath(){}},
    'next/navigation':{}, '../paypal':{}, '@/emails':{sendPurchaseReceipt:async()=>{}},
  }
  let requests=0, code=100, failRequest=false
  const globals={process:{env:{ZARINPAL_MERCHANT_ID:'test',ZARINPAL_CALLBACK_BASE_URL:'https://example.invalid'}},
    fetch:async url=>{
      if(url.includes('request.json')){
        requests++
        if(failRequest) throw Error('gateway unavailable')
        return {ok:true,json:async()=>({data:{code:100,authority:'A'+randomUUID().replaceAll('-','')+'000'}})}
      }
      return {ok:true,json:async()=>({data:{code,ref_id:321}})}
    }}
  const inventory=load('lib/inventory.ts',mocks,globals)
  const verify=load('lib/verify-payment.ts',mocks,globals)
  const actions=load('lib/actions/order.actions.ts',mocks,globals)
  const route=load('app/api/payments/zarinpal/callback/route.ts',mocks,globals)
  const create=async (stock,fields={})=>{
    const _id=objectId()
    await Product.collection.insertOne({_id, name:'محصول آزمایشی', slug:String(_id), category:'test', images:['/a.webp'],
      countInStock:stock,price:2000,isPublished:true,...fields})
    return String(_id)
  }
  const line=(product,quantity=1,extra={})=>({product,quantity,clientId:randomUUID(),...extra})
  const order=async (...items)=>{
    const result=await actions.createOrder({items, paymentMethod:'ZarinPal',shippingMethod:'تیپاکس',
      shippingAddress:{fullName:'آزمایشی',street:'آدرس',city:'شیراز',province:'فارس',phone:'09123456789',postalCode:'1234567890',country:'Iran'}},randomUUID())
    assert.equal(result.success,true,result.message)
    return result.data.orderId
  }
  const callback=async (id,status='OK')=>{
    const {paymentAuthority}=await Order.findById(id)
    return route.GET({nextUrl:new URL('https://example.invalid/?orderId='+id+'&Authority='+paymentAuthority+'&Status='+status)})
  }
  const start=async id=>assert.equal((await actions.createZarinPalPayment(id)).success,true)
  const read=id=>Product.findById(id).select('+allocations').lean()
  const expire=async id=>{
    await Order.updateOne({_id:id},{$set:{inventoryExpires:new Date(0)}})
    await inventory.recoverInventory()
  }
  function crash(phase,id){
    const uri='mongodb://127.0.0.1:'+db.port+'/'+db.name
    const worker=spawnSync(process.execPath,['tests/helpers/inventory-worker.cjs',uri,pid,phase,id],{
      windowsHide:true,encoding:'utf8',timeout:30000,
    })
    assert.equal(worker.status,77,worker.stderr)
  }

  await t.test('12 buyers, one last unit, eight parallel returns and a repeated callback',async()=>{
    const p=await create(1)
    const ids=await Promise.all(Array.from({length:12},()=>order(line(p))))
    const before=requests
    const results=await Promise.all(ids.map(id=>actions.createZarinPalPayment(id)))
    assert.equal(results.filter(r=>r.success).length,1)
    assert.equal(requests-before,1)
    const winner=ids[results.findIndex(r=>r.success)]
    assert.equal((await read(p)).countInStock,1)
    assert.equal((await read(p)).allocations.length,1)
    const returns=await Promise.all(Array.from({length:8},()=>callback(winner)))
    assert.ok(returns.some(url=>url.includes('success')))
    assert.ok(returns.every(url=>/result=(success|pending)/.test(url)))
    assert.match(await callback(winner),/success/)
    await inventory.recoverInventory()
    assert.equal((await read(p)).countInStock,0)
    assert.equal((await Order.findById(winner)).inventoryState,'done')
  })
  await t.test('opposite sides compete only for shared stock and never oversell one side',async()=>{
    for(const split of [true,false]){
      const p=await create(split?2:1,{category:'سینک',...(split?{leftStock:1,rightStock:1}:{})})
      const ids=await Promise.all(['left','right','left','right'].map(basinSide=>order(line(p,1,{basinSide}))))
      const attempts=await Promise.all(ids.map(id=>actions.createZarinPalPayment(id)))
      const winners=ids.filter((id,i)=>attempts[i].success)
      assert.equal(winners.length,split?2:1)
      await Promise.all(winners.map(id=>callback(id)))
      await inventory.recoverInventory()
      const doc=await read(p)
      assert.equal(doc.countInStock,0)
      if(split) assert.deepEqual([doc.rightStock,doc.leftStock],[0,0])
    }
  })
  await t.test('expired reservation survives inconclusive verification and manual attempts until verified',async()=>{
    const p=await create(1), id=await order(line(p)), other=await order(line(p))
    await start(id)
    code=-50
    await expire(id)
    await verify.recoverPayments()
    await inventory.recoverInventory()
    assert.ok((await Order.findById(id)).verificationDue)
    assert.equal((await read(p)).allocations.length,1)
    assert.equal((await actions.updateOrderToPaid(id)).success,false)
    assert.equal((await actions.createZarinPalPayment(other)).success,false)
    code=101
    await Order.updateOne({_id:id},{$set:{verificationDue:new Date(0)}})
    await Promise.all([verify.recoverPayments(), inventory.recoverInventory()])
    assert.equal((await Order.findById(id)).inventoryState,'done')
    assert.equal((await read(p)).countInStock,0)
    code=100
  })
  await t.test('interrupted re-reservation with an existing authority requires a definitive outcome',async()=>{
    const a=await create(1), b=await create(1)
    const id=await order(line(a),line(b))
    await Order.updateOne({_id:id},{$set:{paymentAuthority:'A'+'a'.repeat(35)}})
    crash('reserve',id)
    await expire(id)
    assert.equal((await read(a)).allocations.length,1)
    code=-50
    await verify.recoverPayments()
    assert.ok((await Order.findById(id)).verificationDue)
    assert.equal((await read(a)).allocations.length,1)
    code=-51
    await Order.updateOne({_id:id},{$set:{verificationDue:new Date(0)}})
    await verify.recoverPayments()
    assert.equal((await Order.findById(id)).inventoryState,'released')
    assert.equal((await read(a)).allocations.length,0)
    code=100
  })
  await t.test('lost browser return is recovered from the saved authority',async()=>{
    const p=await create(1), id=await order(line(p))
    await start(id)
    await Order.updateOne({_id:id},{$set:{gatewayCheckAt:new Date(0)}})
    await verify.recoverPayments()
    assert.equal((await Order.findById(id)).isPaid,true)
    assert.equal((await read(p)).countInStock,0)
    await callback(id)
    assert.equal((await read(p)).countInStock,0)
  })
  await t.test('old paid orders are untouched and legacy stock works for manual confirmation',async()=>{
    const p=await create(3), id=await order(line(p))
    await Order.updateOne({_id:id},{$set:{isPaid:true}})
    await inventory.settle(id)
    assert.equal((await read(p)).countInStock,3)
    const manual=await order(line(p,2))
    await Order.updateOne({_id:manual},{$set:{paymentMethod:'Cash On Delivery'}})
    const responses=await Promise.all([actions.updateOrderToPaid(manual),actions.updateOrderToPaid(manual)])
    assert.equal(responses.filter(r=>r.success).length,1)
    assert.equal((await read(p)).countInStock,1)
  })
  await t.test('mixed order, split and shared sides, grade stock and model stock',async()=>{
    const base=await create(4)
    const shared=await create(4,{category:'سینک'})
    const split=await create(6,{category:'سینک',leftStock:2,rightStock:4,
      variants:[{color:'black',countInStock:4,price:1234,discountPercent:10}]})
    const grade=await create(2,{variants:[{color:'grade1',usesProductStock:true,price:1330}]})
    const id=await order(line(base,2),line(shared,1,{basinSide:'left'}),line(shared,2,{basinSide:'right'}),
      line(split,1,{color:'black',basinSide:'left'}),line(split,2,{color:'black',basinSide:'right'}),line(grade,1,{color:'grade1'}))
    await start(id)
    assert.equal((await Order.findById(id)).totalPrice,2000*5+1234*3+1330)
    assert.match(await callback(id),/success/)
    const s=await read(split)
    assert.deepEqual([s.leftStock,s.rightStock,s.countInStock,s.variants[0].countInStock,s.variants[0].discountPercent],[1,2,3,1,10])
    assert.equal((await read(shared)).countInStock,1)
    assert.equal((await read(grade)).countInStock,1)
    assert.equal((await read(base)).countInStock,2)
  })
  await t.test('cancel, expire, rejected initiation and compensation on second product',async()=>{
    const a=await create(1), b=await create(1)
    const x=await order(line(a)), y=await order(line(b)), both=await order(line(a),line(b))
    await start(x)
    code=-51
    await callback(x,'NOK')
    code=100
    assert.equal((await read(a)).allocations.length,0)
    await start(y)
    assert.equal((await actions.createZarinPalPayment(both)).success,false)
    assert.equal((await read(a)).allocations.length,0)
    await expire(y)
    assert.equal((await read(b)).allocations.length,1)
    code=-51
    await verify.recoverPayments()
    code=100
    assert.equal((await read(b)).allocations.length,0)
    failRequest=true
    assert.equal((await actions.createZarinPalPayment(both)).success,false)
    failRequest=false
    assert.equal((await read(a)).allocations.length,0)
    assert.equal((await read(b)).allocations.length,0)
  })
  await t.test('process exit after first hold, first release and first debit',async()=>{
    const a=await create(2), b=await create(2)
    const id=await order(line(a),line(b))
    crash('reserve',id)
    assert.equal((await read(a)).allocations.length,1)
    await expire(id)
    assert.equal((await read(a)).allocations.length,0)
    await inventory.reserve(id)
    crash('release',id)
    await inventory.recoverInventory()
    assert.equal((await read(b)).allocations.length,0)
    await start(id)
    await Order.updateOne({_id:id},{$set:inventory.paidFields()})
    crash('settle',id)
    assert.equal((await read(a)).countInStock,1)
    assert.equal((await read(b)).countInStock,2)
    await inventory.recoverInventory()
    await inventory.recoverInventory()
    for(const p of [a,b]){
      assert.equal((await read(p)).countInStock,1)
      assert.equal((await read(p)).allocations.length,0)
    }
  })
  await t.test('verified 100 with DB write failure recovers by 101 without second charge',async()=>{
    const p=await create(2), id=await order(line(p))
    await start(id)
    // Disconnect a real second MongoClient after the provider has verified.
    const uri='mongodb://127.0.0.1:'+db.port+'/'+db.name
    const temporary=await mongoose.createConnection(uri,{directConnection:true,bufferCommands:false}).asPromise()
    const schema=Order.schema.clone()
    schema.set('bufferCommands',false)
    const TempOrder=temporary.model('InterruptedOrder',schema,'orders')
    const interrupted=load('lib/verify-payment.ts',{...mocks,'./db/models/order.model':TempOrder},{
      ...globals,fetch:async(...args)=>{
        const response=await globals.fetch(...args)
        await temporary.close()
        return response
      },
    })
    const before=await TempOrder.findById(id)
    try { await assert.rejects(interrupted.verifyPayment(before,before.paymentAuthority)) }
    finally { await temporary.close() }
    assert.equal((await Order.findById(id)).isPaid,false)
    assert.ok((await Order.findById(id)).verificationDue)
    await expire(id)
    assert.equal((await read(p)).allocations.length,1)
    assert.match(await callback(id,'NOK'),/pending/)
    assert.equal((await read(p)).allocations.length,1)
    await Order.updateOne({_id:id},{$set:{verificationDue:new Date(0)}})
    code=101
    await verify.recoverPayments()
    code=100
    assert.equal((await Order.findById(id)).paymentRefId,'321')
    assert.equal((await read(p)).countInStock,1)
    await callback(id)
    assert.equal((await read(p)).countInStock,1)
  })
  await t.test('late successful payment after expiry stays paid and blocked for fulfillment',async()=>{
    const p=await create(1), first=await order(line(p)), second=await order(line(p))
    await start(first)
    await expire(first)
    assert.equal((await actions.createZarinPalPayment(second)).success,false)
    code=-51
    await verify.recoverPayments()
    code=100
    await start(second)
    await callback(second)
    await callback(first)
    const pending=await Order.findById(first)
    assert.equal(pending.isPaid,true)
    assert.equal(pending.inventoryState,'settling')
    assert.equal((await actions.deliverOrder(first)).success,false)
    assert.equal((await read(p)).countInStock,0)
    await Product.updateOne({_id:p},{$set:{countInStock:1}})
    await inventory.settle(first)
    assert.equal((await Order.findById(first)).inventoryState,'done')
    assert.equal((await read(p)).countInStock,0)
  })
})
