import 'package:flutter/material.dart';
import '../../widgets/surface_card.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: const [
        SurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Account & Preferences', style: TextStyle(fontWeight: FontWeight.w600)),
              SizedBox(height: 8),
              Text('Language: English / नेपाली', style: TextStyle(color: Color(0xFFCBD5E1), fontSize: 13)),
              SizedBox(height: 4),
              Text('Calendar: AD / Bikram Sambat (BS)', style: TextStyle(color: Color(0xFFCBD5E1), fontSize: 13)),
            ],
          ),
        ),
      ],
    );
  }
}
