export function resetEmail(code,pin,{preview=false}={}){
  if(!/^[A-F0-9]{12}$/.test(code)||!/^\d{8}$/.test(pin))throw Error('Invalid email parameters')
  const url=preview?'https://www.carvebound.com/':'https://www.carvebound.com/#trip='+code
  const subject=(preview?'[Test] ':'')+'Reset your Carvebound organizer password'
  const intro=preview?'This is a preview. The sample code below cannot change your password.':
    'Enter this code in the organizer password reset form for trip '+code+'.'
  const footer="If you didn’t request a reset, you can ignore this email. Your password hasn’t changed."
  const text=[intro,pin,'Your code expires in 15 minutes. Never share it.',footer,url].join('\n\n')
  const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${subject}</title></head>
<body style="margin:0;background:#edf4fa;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">Your one-time organizer code expires in 15 minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#edf4fa"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #d7e4ef">
<tr><td bgcolor="#0a1932" style="padding:26px 7%;color:white;font-size:25px;font-weight:bold;letter-spacing:-1px;border-bottom:4px solid #73dafa">
<span style="color:#81dfff;font-size:29px">△</span> Carvebound</td></tr>
<tr><td style="padding:34px 7% 28px;color:#142744">
<div style="font-size:11px;letter-spacing:2px;font-weight:bold;color:#486487">GROUP TRIPS &nbsp; / &nbsp; ORGANIZER ACCESS</div>
<h1 style="margin:12px 0 16px;font-size:27px;line-height:1.2;letter-spacing:-.8px">Reset your password</h1>
<p style="font-size:16px;line-height:1.55;color:#415775;margin:0 0 24px">${intro}</p>
<div style="background:#eff8ff;border:1px solid #c1e6fa;border-radius:14px;padding:22px 0;text-align:center">
<div style="font-size:12px;color:#425877;font-weight:bold;letter-spacing:1.5px">ONE-TIME CODE</div>
<div style="font:700 30px/1.7 Menlo,Consolas,monospace;letter-spacing:4px;color:#0a3052">${pin}</div>
<div style="font-size:14px;color:#415775">Expires in 15 minutes</div></div>
<p style="font-size:14px;line-height:1.6;color:#425877;margin:22px 0 0"><strong>Never share this code.</strong> ${footer}</p>
</td></tr>
<tr><td style="border-top:1px solid #dde8f2;padding:18px 7%;font-size:14px;color:#475b77">
<a style="color:#145777;font-weight:bold" href="${url}">${preview?'Visit Carvebound':'Open your trip'}</a> &nbsp; · &nbsp; carvebound.com</td></tr>
</table></td></tr></table></body></html>`
  return {subject,text,html}
}
