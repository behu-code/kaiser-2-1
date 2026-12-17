package uz.kaiser.app;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import android.app.Dialog;
import android.os.Message;
import android.view.ViewGroup;
public class MainActivity extends Activity {
 private WebView web;
 private static final String HOME="https://kaiser-app-22-dtwj.onrender.com";
 @Override public void onCreate(Bundle state){super.onCreate(state);web=new WebView(this);setContentView(web);configure(web);web.loadUrl(HOME);}
 private void configure(WebView w){
  WebSettings s=w.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setSupportMultipleWindows(true);s.setJavaScriptCanOpenWindowsAutomatically(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(w,true);
  w.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){Uri u=req.getUrl();String scheme=u.getScheme();if("https".equals(scheme))return false;if("tg".equals(scheme)){try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception e){} }return true;}});
  w.setWebChromeClient(new WebChromeClient(){@Override public boolean onCreateWindow(WebView v,boolean dialog,boolean gesture,Message result){if(!gesture)return false;Dialog d=new Dialog(MainActivity.this);WebView popup=new WebView(MainActivity.this);configure(popup);popup.setWebChromeClient(new WebChromeClient(){@Override public void onCloseWindow(WebView x){d.dismiss();}});d.setContentView(popup);d.setOnDismissListener(a->popup.destroy());d.show();d.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT);((WebView.WebViewTransport)result.obj).setWebView(popup);result.sendToTarget();return true;}});
 }
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
}