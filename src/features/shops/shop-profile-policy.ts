export type ShopProfileData={revision:number;name:string;address:string;phone:string;logoMediaId:string|null};

export function validShopProfile(value:unknown):value is ShopProfileData{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const data=value as Record<string,unknown>;
 return Object.keys(data).length===5&&Number.isInteger(data.revision)&&Number(data.revision)>=0&&Number(data.revision)<=2147483646
  &&typeof data.name==='string'&&data.name.trim().length>0&&data.name.length<=150
  &&typeof data.address==='string'&&data.address.length<=500
  &&typeof data.phone==='string'&&data.phone.length<=40
  &&(data.logoMediaId===null||typeof data.logoMediaId==='string'&&/^[0-9a-f-]{36}$/i.test(data.logoMediaId));
}
