package app.mydailycloset;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SubjectLiftPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
